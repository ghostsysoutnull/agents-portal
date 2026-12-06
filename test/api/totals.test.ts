import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import { noon, Portal, task } from "./portal.ts";

const MINUTE = 60_000;

// A portal with the project AP and its session 1, opened at noon by the
// Claude Code session of the fixture batches. The session claims the task
// AP-1 at minute 1, reports a model request from minute 2 to 4, and marks
// AP-1 done at minute 10.
async function portalWithWorkDone(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(10);
	await portal.postLogs(
		batchOf({
			...apiRequest(noon.add({ minutes: 4 })),
			duration_ms: { intValue: 2 * MINUTE },
		}),
	);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	return portal;
}

test("the totals of everything answer up to now, with no start", async () => {
	const portal = await portalWithWorkDone();

	const { status, body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(
		[status, body.to, "from" in body],
		[200, "2026-12-04T12:10:00Z", false],
	);
});

test("the totals answer with the record's figures and rows", async () => {
	const portal = await portalWithWorkDone();

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(
		[
			body.usage.map((total: { requests: number }) => total.requests),
			body.time.workingMs,
			body.itemsDone,
			body.rows.map((row: { kind: string; elapsedMs: number }) => [
				row.kind,
				row.elapsedMs,
			]),
		],
		[[1], 2 * MINUTE, 1, [["task", 10 * MINUTE]]],
	);
});

test("the totals of the last 7 days start 7 times 24 hours back", async () => {
	const portal = await portalWithWorkDone();

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.equal(body.from, "2026-11-27T12:10:00Z");
});

test("the totals of the last 30 days start 30 times 24 hours back", async () => {
	const portal = await portalWithWorkDone();

	const { body } = await portal.get("/projects/AP/totals?days=30");

	assert.equal(body.from, "2026-11-04T12:10:00Z");
});

test("the totals of a period hold only what happened in it", async () => {
	const portal = await portalWithWorkDone();
	portal.atMinute(8 * 24 * 60);

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual([body.usage, body.itemsDone, body.rows], [[], 0, []]);
});

test("the totals of any other number of days are refused", async () => {
	const portal = await portalWithWorkDone();

	for (const days of ["14", "0", "seven", ""]) {
		const answer = await portal.get(`/projects/AP/totals?days=${days}`);

		assert.equal(answer.status, 400, `days=${days}`);
		assert.match(answer.body.refusal, /"days"/);
	}
});

test("the totals of a project that does not exist are not found", async () => {
	const portal = await portalWithWorkDone();

	const answer = await portal.get("/projects/XX/totals");

	assert.deepEqual(
		[answer.status, answer.body.projects],
		[404, [{ key: "AP", name: "Agents Portal" }]],
	);
});

async function portalWithRequestAndDefect(): Promise<Portal> {
	const portal = await portalWithWorkDone();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "The first defect",
		description: "",
	});
	return portal;
}

test("a project with no work has no rows of agents and of defects", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual([body.agents, body.defects], [[], []]);
});

test("the totals answer with a row for the main agent and a row for the defect, after the rows", async () => {
	const portal = await portalWithRequestAndDefect();

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(
		[Object.keys(body).slice(-7, -4), body.agents, body.defects],
		[
			["rows", "agents", "defects"],
			[
				{
					main: true,
					model: "claude-haiku-5-5",
					effort: "medium",
					runs: 1,
					inputTokens: 10,
					outputTokens: 20,
					cacheReadTokens: 30,
					cacheCreationTokens: 40,
					costUsd: 0.25,
					workingMs: 2 * MINUTE,
					workingShare: 1,
					costShare: 1,
				},
			],
			[
				{
					id: "AP-2",
					title: "The first defect",
					status: "open",
					foundAt: "2026-12-04T12:10:00Z",
					time: { workingMs: 0, waitingMs: 0 },
				},
			],
		],
	);
});

test("the rows of agents and of defects of a period leave out what happened before it", async () => {
	const portal = await portalWithRequestAndDefect();
	portal.atMinute(8 * 24 * 60);

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual([body.agents, body.defects], [[], []]);
});

const FINDING = "/projects/AP/items/AP-1/finding";
const DAYS = 24 * 60;

// The project AP with the task AP-1, a fault in the developer's work found by
// the reviewer, and a finding the tester found that was rejected.
async function portalWithFaultAndRejectedFinding(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post(FINDING, {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post(FINDING, {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});
	return portal;
}

function figuresOfFindingsIn(body: Record<string, unknown>) {
	const { faultsCaught, findingsRejected, faultsBy, finders } = body;
	return { faultsCaught, findingsRejected, faultsBy, finders };
}

const FIGURES_OF_FAULT_AND_REJECTED_FINDING = {
	faultsCaught: 1,
	findingsRejected: 1,
	faultsBy: [
		{
			countsAgainst: "developer",
			faultsCaught: 1,
			mixedFindings: 0,
			foundBy: [{ name: "reviewer", count: 1 }],
		},
	],
	finders: [
		{
			foundBy: "reviewer",
			faultsFound: 1,
			findingsRejected: 0,
			findingsForLater: 0,
			mixedFindings: 0,
		},
		{
			foundBy: "tester",
			faultsFound: 0,
			findingsRejected: 1,
			findingsForLater: 0,
			mixedFindings: 0,
		},
	],
};

test("a project with no work has no faults, no rejected findings and no rework", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(
		[
			body.faultsCaught,
			body.findingsRejected,
			body.rework,
			body.faultsBy,
			body.finders,
		],
		[0, 0, { usage: [], workingMs: 0 }, [], []],
	);
});

test("the totals answer with the faults, the rejected findings and who found them", async () => {
	const portal = await portalWithFaultAndRejectedFinding();

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(
		figuresOfFindingsIn(body),
		FIGURES_OF_FAULT_AND_REJECTED_FINDING,
	);
});

test("the totals of the last 7 days hold the findings recorded in them", async () => {
	const portal = await portalWithFaultAndRejectedFinding();

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual(
		figuresOfFindingsIn(body),
		FIGURES_OF_FAULT_AND_REJECTED_FINDING,
	);
});

test("the totals of the last 7 days leave out the findings recorded before them", async () => {
	const portal = await portalWithFaultAndRejectedFinding();
	portal.atMinute(8 * DAYS);

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual(figuresOfFindingsIn(body), {
		faultsCaught: 0,
		findingsRejected: 0,
		faultsBy: [],
		finders: [],
	});
});

const KEYS_AFTER_THE_PERIOD = [
	"usage",
	"unassigned",
	"time",
	"itemsDone",
	"defectsFound",
	"defectsWorkedOn",
	"overhead",
	"faultsCaught",
	"findingsRejected",
	"rework",
	"rows",
	"agents",
	"defects",
	"faultsBy",
	"finders",
	"faultsByItem",
	"weeks",
];

test("the totals answer has its keys in the order of the design", async () => {
	const portal = await portalWithFaultAndRejectedFinding();

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(Object.keys(body), ["to", ...KEYS_AFTER_THE_PERIOD]);
});

test("the totals answer of a period has the key of its start right after the key of its end", async () => {
	const portal = await portalWithFaultAndRejectedFinding();

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual(Object.keys(body), ["to", "from", ...KEYS_AFTER_THE_PERIOD]);
});

const WEEK_FIGURES = [
	"startsAt",
	"inputTokens",
	"outputTokens",
	"cacheReadTokens",
	"cacheCreationTokens",
	"costUsd",
	"workingMs",
	"waitingMs",
	"defectsFound",
	"faultsCaught",
];

test("the totals answer has the week of a request, with the text of the moment it starts at and each figure", async () => {
	const portal = await portalWithWorkDone();

	const { body } = await portal.get("/projects/AP/totals");

	const [week] = body.weeks;
	assert.deepEqual(
		[body.weeks.length, Object.keys(week), week.startsAt, week.workingMs],
		[1, WEEK_FIGURES, "2026-11-30T00:00:00Z", 2 * MINUTE],
	);
});

test("the weeks of a period have no request from before it", async () => {
	const portal = await portalWithWorkDone();
	portal.atMinute(8 * DAYS);

	const { body } = await portal.get("/projects/AP/totals?days=7");

	assert.deepEqual(
		body.weeks.map((week: { startsAt: string; inputTokens: number }) => [
			week.startsAt,
			week.inputTokens,
		]),
		[
			["2026-11-30T00:00:00Z", 0],
			["2026-12-07T00:00:00Z", 0],
		],
	);
});

// The portal with a clock in a time zone, with the project AP created at noon.
async function portalInTimeZone(timeZone: string) {
	const clock = { now: () => noon, timeZone };
	const app = assembleApp({
		record: assembleRecord(new DatabaseSync(":memory:"), clock),
		allowedHosts: ["127.0.0.1:4270"],
		clock,
		timeZone,
		output: { print: () => {} },
	});
	await app.request("http://127.0.0.1:4270/api/projects", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ key: "AP", name: "Agents Portal" }),
	});
	return app;
}

test("the weeks of a record whose clock is in a time zone start on Monday in that zone", async () => {
	const app = await portalInTimeZone("America/Sao_Paulo");

	const response = await app.request(
		"http://127.0.0.1:4270/api/projects/AP/totals",
	);

	const { weeks } = await response.json();
	assert.deepEqual(
		weeks.map((week: { startsAt: string }) => week.startsAt),
		["2026-11-30T03:00:00Z"],
	);
});

// The project AP with its session 1 and the task AP-1, claimed at minute 1,
// with a fault against the developer and a rejected finding, and marked done
// at minute 10.
async function portalWithDoneItemWithFaultAndRejectedFinding(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	portal.atMinute(1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(FINDING, {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post(FINDING, {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});
	portal.atMinute(10);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	return portal;
}

test("the totals of a project with no work have no row of faults by work item", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(body.faultsByItem, []);
});

test("the totals answer with a row of faults by work item, with the time it was marked done as text", async () => {
	const portal = await portalWithDoneItemWithFaultAndRejectedFinding();

	const { body } = await portal.get("/projects/AP/totals");

	assert.deepEqual(body.faultsByItem, [
		{
			id: "AP-1",
			title: "The first task",
			status: "done",
			doneAt: "2026-12-04T12:10:00Z",
			faults: [{ name: "developer", count: 1 }],
			findingsRejected: 1,
			findingsBefore: 0,
		},
	]);
});
