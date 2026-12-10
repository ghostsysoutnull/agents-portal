import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import {
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const MORE_THAN_TWENTY = 25;

const NO_TIME = { workingMs: 0, waitingMs: 0, unassignedWorkingMs: 0 };

type Listed = { readonly number: number };

// A portal with the project AP and nothing in it.
async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

// The same, with so many sessions, all opened at noon.
async function portalWithSessions(count: number): Promise<Portal> {
	const portal = await portalWithProject();
	for (let session = 1; session <= count; session++) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
	return portal;
}

// Session 1 of AP, led by the Claude Code session of the batches, with two
// model requests reported at minute 3, and session 2, which reported none.
async function portalWithReports(): Promise<Portal> {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	portal.atMinute(3);
	await portal.postLogs(
		batchOf(
			apiRequest(noon.add({ minutes: 1 })),
			apiRequest(noon.add({ minutes: 2 })),
		),
	);
	return portal;
}

async function listedOf(portal: Portal, project = "AP") {
	return (await portal.get(`/projects/${project}/sessions`)).body.sessions;
}

test("a project with no session answers when, the project and no sessions", async () => {
	const portal = await portalWithProject();

	const { status, body } = await portal.get("/projects/AP/sessions");

	assert.equal(status, 200);
	assert.deepEqual(body, {
		asOf: "2026-12-04T12:00:00Z",
		project: { key: "AP", name: "Agents Portal" },
		sessions: [],
	});
});

test("a session keeps every field it had, with its value, and gains its usage and its time", async () => {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
		folder: "/home/me/agents-portal",
	});
	await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "all sessions page",
	});
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const { session } = (await portal.get("/projects/AP/sessions/1")).body;

	const [listed] = await listedOf(portal);

	assert.deepEqual(Object.keys(session).toSorted(), [
		"agent",
		"claudeCodeSessionId",
		"endedAt",
		"folder",
		"lastSignOfLife",
		"name",
		"number",
		"startedAt",
		"state",
	]);
	assert.deepEqual(listed, { ...session, usage: [], time: NO_TIME });
});

test("a session none of whose runs reported has no usage and no last report", async () => {
	const portal = await portalWithReports();

	const [, second] = await listedOf(portal);

	assert.deepEqual(second.usage, []);
	assert.equal("lastReportAt" in second, false);
});

test("a session that reported has the usage, the time and the last report of its runs, as on its own address", async () => {
	const portal = await portalWithReports();
	const { runs, time } = (await portal.get("/projects/AP/sessions/1")).body;

	const [first] = await listedOf(portal);

	assert.deepEqual(
		{
			usage: first.usage,
			time: first.time,
			lastReportAt: first.lastReportAt,
		},
		{ usage: runs[0].usage, time, lastReportAt: runs[0].lastReportAt },
	);
	assert.equal(first.lastReportAt, "2026-12-04T12:02:00Z");
});

test("a session reads the same as in the Project answer's recent sessions", async () => {
	const portal = await portalWithReports();
	const { recentSessions } = (await portal.get("/projects/AP")).body;

	const listed = await listedOf(portal);

	assert.deepEqual(
		listed.toReversed(),
		recentSessions.map(({ session, ...spending }: { session: object }) => ({
			...session,
			...spending,
		})),
	);
});

test("the sessions are by number, the first first", async () => {
	const portal = await portalWithSessions(3);

	const listed = await listedOf(portal);

	assert.deepEqual(
		listed.map(({ number }: Listed) => number),
		[1, 2, 3],
	);
});

test("every session is listed, not only the last twenty", async () => {
	const portal = await portalWithSessions(MORE_THAN_TWENTY);

	const listed = await listedOf(portal);

	assert.equal(listed.length, MORE_THAN_TWENTY);
	assert.equal(listed[0].number, 1);
	assert.equal(listed.at(-1).number, MORE_THAN_TWENTY);
});

test("a session that handed off, one found dead and one live are listed with their states", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(40);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const listed = await listedOf(portal);

	assert.deepEqual(
		listed.map(({ state }: { state: string }) => state),
		["ended", "dead", "live"],
	);
	assert.equal(listed[0].endedAt, "2026-12-04T12:05:00Z");
	assert.equal("endedAt" in listed[1], false);
});

test("the sessions of another project are its own, under the same numbers", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/XY/lead", { agent: "Another agent" });

	const { body } = await portal.get("/projects/XY/sessions");

	assert.deepEqual(body.project, { key: "XY", name: "Another project" });
	assert.deepEqual(
		body.sessions.map(({ number, agent }: Listed & { agent: string }) => ({
			number,
			agent,
		})),
		[{ number: 1, agent: "Another agent" }],
	);
});

test("the sessions of a project that does not exist are refused with the projects that exist", async () => {
	const portal = await portalWithProject();

	const { status, body } = await portal.get("/projects/XY/sessions");

	assert.equal(status, 404);
	assert.match(body.refusal, /XY/);
	assert.deepEqual(body.projects, [{ key: "AP", name: "Agents Portal" }]);
});
