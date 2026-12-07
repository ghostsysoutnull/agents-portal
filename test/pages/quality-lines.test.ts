import assert from "node:assert/strict";
import { test } from "node:test";
import type { TotalsAnswer } from "../../src/pages/totals-answer.ts";
import { noon, Portal, task } from "../api/portal.ts";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	subAgentRequest,
} from "../telemetry/batches.ts";
import {
	afterMarker,
	captured,
	emptyAnswer,
	figuresOf,
	linesOf,
	mainRequest,
	pageOf,
	portalWithSessionHoldingAP1,
	portalWithWork,
	qualityPage,
	rowsOf,
	sectionOf,
	subHeadOf,
} from "./quality-portals.ts";

const MINUTE = 60_000;

// The text of one of the five lines, by its name.
function lineOf(
	answer: Partial<TotalsAnswer>,
	name: string,
): string | undefined {
	const line = linesOf(pageOf(emptyAnswer(answer))).find((each) =>
		each.startsWith(name),
	);
	assert.notEqual(line, undefined, `The page has no line ${name}`);
	return line;
}

test("a project with nothing has its seven figures, the five lines for nothing, six empty tables, three empty charts and one week", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await qualityPage(portal);

	assert.deepEqual(figuresOf(page), [
		["0", "tokens"],
		["$0.00", "cost (estimate)"],
		["0 s", "working time"],
		["0 s", "waiting"],
		["0", "work items done"],
		["0", "defects found"],
		["0", "faults caught"],
	]);
	assert.deepEqual(linesOf(page), [
		"Caught in review: nothing found yet.",
		"Fixing defects: no working time on work items.",
		"Rework, at least: none recorded.",
		"Not assigned to a work item: none recorded.",
		"The portal's own share: no calls.",
	]);
	const emptyLines = [
		"No work item was marked done in this period.",
		"No agent reported in this period.",
		"No fault was caught in this period.",
		"Nothing was found in this period.",
		"No fault was caught and no finding was rejected in this period.",
		"No defect was found in this period.",
	];
	for (const line of emptyLines) {
		assert.ok(page.includes(`<p class="muted">${line}</p>`), line);
	}
	assert.equal(page.split("Nothing in this period.").length - 1, 3);
	assert.deepEqual(
		rowsOf(afterMarker(sectionOf(page, "Trends"), subHeadOf("Each week"))),
		[["2026-11-30", "0", "$0.00", "0 s", "0 s", "0", "0"]],
	);
});

test("the figures and the lines of a project with work are the record's", async () => {
	const portal = await portalWithWork();

	const page = await qualityPage(portal);

	assert.deepEqual(figuresOf(page), [
		["400", "tokens"],
		["$1.00", "cost (estimate)"],
		["6 min", "working time"],
		["5 min", "waiting"],
		["2", "work items done"],
		["1", "defect found"],
		["1", "fault caught"],
	]);
	assert.deepEqual(linesOf(page), [
		"Caught in review: 50%, 1 fault caught and 1 defect found.",
		"Fixing defects: 33% of the working time on work items, 2 min on 1 defect.",
		"Rework, at least: none recorded.",
		"Not assigned to a work item: 100 tokens, $0.25 (estimate), 0 s of working time.",
		"The portal's own share: 31.25% of the tokens (estimate), 1 call.",
	]);
});

test("the tokens of the figure show their four kinds under the pointer, and no other count of tokens does", async () => {
	const portal = await portalWithWork();

	const page = await qualityPage(portal);

	assert.equal(page.split('title="input ').length - 1, 1);
	assert.ok(
		page.includes(
			'<span title="input 40, output 80, cache read 120, cache creation 160">400</span>',
		),
	);
});

test("caught in review gives the share and the counts, in the singular for one", () => {
	const answers = [
		{ faultsCaught: 492, defectsFound: 18 },
		{ faultsCaught: 1, defectsFound: 1 },
	];

	assert.deepEqual(
		answers.map((answer) => lineOf(answer, "Caught in review:")),
		[
			"Caught in review: 96%, 492 faults caught and 18 defects found.",
			"Caught in review: 50%, 1 fault caught and 1 defect found.",
		],
	);
});

test("a share that is exactly a half rounds upward, and one above 0 that rounds to 0 reads under 1%", () => {
	const answers = [
		{ faultsCaught: 1, defectsFound: 7 },
		{ faultsCaught: 1, defectsFound: 400 },
	];

	assert.deepEqual(
		answers.map((answer) => lineOf(answer, "Caught in review:")),
		[
			"Caught in review: 13%, 1 fault caught and 7 defects found.",
			"Caught in review: under 1%, 1 fault caught and 400 defects found.",
		],
	);
});

test("a count of a thousand or more that is not of tokens has its thousands separated", () => {
	const line = lineOf(
		{ faultsCaught: 1234, defectsFound: 0 },
		"Caught in review:",
	);

	assert.equal(
		line,
		"Caught in review: 100%, 1,234 faults caught and 0 defects found.",
	);
});

test("fixing defects gives the share of the working time on work items, the length and the count of defects", () => {
	const time = {
		workingMs: 50_000_000,
		waitingMs: 0,
		unassignedWorkingMs: 3_500_000,
		defectWorkingMs: 3_720_000,
	};

	assert.deepEqual(
		[12, 1, 2].map((defectsWorkedOn) =>
			lineOf({ time, defectsWorkedOn }, "Fixing defects:"),
		),
		[
			"Fixing defects: 8% of the working time on work items, 1 h 2 min on 12 defects.",
			"Fixing defects: 8% of the working time on work items, 1 h 2 min on 1 defect.",
			"Fixing defects: 8% of the working time on work items, 1 h 2 min on 2 defects.",
		],
	);
});

test("the portal's own share gives two decimals and the calls, in the singular for one", () => {
	const shares = [
		{ calls: 523, estimatedShare: 0.0002 },
		{ calls: 1, estimatedShare: 0.015 },
		{ calls: 2, estimatedShare: 1.2345 },
	];

	assert.deepEqual(
		shares.map((overhead) => lineOf({ overhead }, "The portal's own share:")),
		[
			"The portal's own share: 0.02% of the tokens (estimate), 523 calls.",
			"The portal's own share: 1.50% of the tokens (estimate), 1 call.",
			"The portal's own share: 123.45% of the tokens (estimate), 2 calls.",
		],
	);
});

// A request of the developer's run that ends so many minutes after noon and
// took so many.
function developerRequest(endsAt: number, took: number) {
	return {
		...subAgentRequest(noon.add({ minutes: endsAt }), "dev-1", "developer"),
		duration_ms: { intValue: took * MINUTE },
	};
}

// A session that holds no work item, and reports a model request.
async function portalWithSessionHoldingNothing(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(5);
	await portal.postLogs(batchOf(mainRequest(4, 2)));
	return portal;
}

test("fixing defects with no working time on work items says so, on a page whose other figures are not 0", async () => {
	const portal = await portalWithSessionHoldingNothing();

	const page = await qualityPage(portal);

	assert.deepEqual(figuresOf(page).slice(0, 4), [
		["100", "tokens"],
		["$0.25", "cost (estimate)"],
		["2 min", "working time"],
		["0 s", "waiting"],
	]);
	assert.equal(
		linesOf(page)[1],
		"Fixing defects: no working time on work items.",
	);
});

test("the portal's own share with calls and no usage has the calls alone", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.measureToolCall(1, 100, 400);
	await portal.measureToolCall(1, 100, 400);

	const page = await qualityPage(portal);

	assert.equal(linesOf(page)[4], "The portal's own share: 2 calls.");
});

test("rework has the tokens, the money and the working time spent after a fault, with plain counts", async () => {
	const portal = await portalWithSessionHoldingAP1();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	portal.atMinute(9);
	await portal.postLogs(
		batchOf(developerRequest(3, 2), developerRequest(8, 2)),
	);

	const page = await qualityPage(portal);

	assert.equal(
		linesOf(page)[2],
		"Rework, at least: 100 tokens, $0.25 (estimate), 2 min of working time.",
	);
	const lines = captured(/<ul class="lines">([\s\S]*?)<\/ul>/, page);
	assert.doesNotMatch(lines, /title=/);
});

test("a figure of one reads in the singular", async () => {
	const portal = await portalWithSessionHoldingAP1();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await qualityPage(portal);

	assert.deepEqual(figuresOf(page).slice(4), [
		["1", "work item done"],
		["1", "defect found"],
		["1", "fault caught"],
	]);
});

test("a figure of many reads in the plural", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "The second defect",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-2/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "Another fault.",
	});

	const page = await qualityPage(portal);

	assert.deepEqual(figuresOf(page).slice(4), [
		["2", "work items done"],
		["2", "defects found"],
		["2", "faults caught"],
	]);
});

test("a portal's share above 0 that rounds to 0.00 reads under 0.01%, which the portal's own record cannot make", () => {
	const overhead = { calls: 4, estimatedShare: 0.00001 };

	const line = lineOf({ overhead }, "The portal's own share:");

	assert.equal(
		line,
		"The portal's own share: under 0.01% of the tokens (estimate), 4 calls.",
	);
});
