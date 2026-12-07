import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	AgentRowAnswer,
	DefectRowAnswer,
	FaultsByRowAnswer,
	FinderRowAnswer,
	TotalsAnswer,
	WorkItemRowAnswer,
} from "../../src/pages/totals-answer.ts";
import { batchOf, inSession, SECOND_SESSION_ID } from "../telemetry/batches.ts";
import {
	captured,
	emptyAnswer,
	mainRequest,
	pageOf,
	portalWithWork,
	qualityPage,
	rowsOf,
	sectionOf,
	textOf,
} from "./quality-portals.ts";

const MINUTE = 60_000;
const NO_TOKENS = {
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 0,
};
const OPUS = { model: "claude-opus-5-5", effort: "medium" };

function sectionRows(
	answer: Partial<TotalsAnswer>,
	heading: string,
): string[][] {
	return rowsOf(sectionOf(pageOf(emptyAnswer(answer)), heading));
}

function workRow(more: Partial<WorkItemRowAnswer> = {}): WorkItemRowAnswer {
	return {
		kind: "feature",
		...OPUS,
		itemsDone: 2,
		mixedItems: 0,
		...NO_TOKENS,
		workingMs: 0,
		elapsedMs: 0,
		defectsCaused: 0,
		...more,
	};
}

test("a row of work items done has each column, and the averages under the figures", () => {
	const row = workRow({
		mixedItems: 2,
		inputTokens: 100_000,
		outputTokens: 20_000,
		cacheReadTokens: 373_826,
		costUsd: 13.72,
		workingMs: 8 * MINUTE,
		elapsedMs: 20 * MINUTE,
		defectsCaused: 1,
	});

	const rows = sectionRows(
		{ rows: [row] },
		"By kind of work, model and effort",
	);

	assert.deepEqual(rows, [
		[
			"◆feature",
			"claude-opus-5-5, medium | 2 mixed",
			"2",
			"493,826 | 246,913 per item",
			"$13.72 | $6.86 per item",
			"8 min | 4 min per item",
			"10 min",
			"1 | 0.50 per item",
		],
	]);
});

test("the kind of a row of work items is a pill", () => {
	const page = pageOf(emptyAnswer({ rows: [workRow({ kind: "defect" })] }));

	assert.ok(
		page.includes(
			'<td class="kind-cell" data-sort-word="defect"><span class="kind-pill k-defect"><span class="sym">▲</span>defect</span></td>',
		),
	);
});

test("a row of work items with no report reads no data in four cells and writes its elapsed time and its defects caused", () => {
	const row = workRow({
		kind: "task",
		model: undefined,
		effort: undefined,
		itemsDone: 3,
		elapsedMs: 3 * MINUTE,
		defectsCaused: 1,
	});

	const rows = sectionRows(
		{ rows: [row] },
		"By kind of work, model and effort",
	);

	assert.deepEqual(rows, [
		[
			"■task",
			"no data",
			"3",
			"no data",
			"no data",
			"no data",
			"1 min",
			"1 | 0.33 per item",
		],
	]);
});

test("money reads no data when the tokens are 0, and a row with no work item done has no average", () => {
	const row = workRow({
		itemsDone: 0,
		inputTokens: 100,
		costUsd: 1,
		workingMs: MINUTE,
	});

	const rows = sectionRows(
		{ rows: [row] },
		"By kind of work, model and effort",
	);

	assert.deepEqual(rows, [
		[
			"◆feature",
			"claude-opus-5-5, medium",
			"0",
			"100",
			"$1.00",
			"1 min",
			"",
			"0",
		],
	]);
});

test("the work items done of a project are one row for each kind, model and effort", async () => {
	const portal = await portalWithWork();

	const rows = rowsOf(
		sectionOf(await qualityPage(portal), "By kind of work, model and effort"),
	);

	assert.deepEqual(rows, [
		[
			"▲defect",
			"no data",
			"1",
			"no data",
			"no data",
			"2 min | 2 min per item",
			"14 min",
			"0 | 0.00 per item",
		],
		[
			"■task",
			"claude-haiku-5-5, medium",
			"1",
			"300 | 300 per item",
			"$0.75 | $0.75 per item",
			"4 min | 4 min per item",
			"10 min",
			"1 | 1.00 per item",
		],
	]);
});

function agentRow(more: Partial<AgentRowAnswer> = {}): AgentRowAnswer {
	return { ...OPUS, runs: 1, ...NO_TOKENS, workingMs: 0, ...more };
}

test("the rows of agents are the main agent, a type of sub-agent and the sub-agents with no type, each column", async () => {
	const portal = await portalWithWork();

	const rows = rowsOf(sectionOf(await qualityPage(portal), "Agents"));

	assert.deepEqual(rows, [
		[
			"main",
			"claude-haiku-5-5, medium",
			"1",
			"200",
			"$0.50",
			"50%",
			"4 min",
			"67%",
		],
		[
			"developer",
			"claude-haiku-5-5, medium",
			"1",
			"100",
			"$0.25",
			"25%",
			"1 min",
			"17%",
		],
		[
			"sub-agent",
			"claude-haiku-5-5, medium",
			"1",
			"100",
			"$0.25",
			"25%",
			"1 min",
			"17%",
		],
	]);
});

test("the main agents of two sessions are one row with two runs", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: SECOND_SESSION_ID,
	});
	await portal.postLogs(
		batchOf(inSession(mainRequest(15, 1), SECOND_SESSION_ID)),
	);

	const rows = rowsOf(sectionOf(await qualityPage(portal), "Agents"));

	assert.deepEqual(rows[0]?.slice(0, 4), [
		"main",
		"claude-haiku-5-5, medium",
		"2",
		"300",
	]);
});

test("the marks of the agents are the marks of who", async () => {
	const portal = await portalWithWork();

	const section = sectionOf(await qualityPage(portal), "Agents");

	for (const mark of [
		'<span class="mark violet">main</span>',
		'<span class="mark blue">developer</span>',
		'<span class="mark grey">sub-agent</span>',
	]) {
		assert.ok(section.includes(mark), mark);
	}
});

test("an agent with no model reads no data, one with no share has it empty, and a share above 0 that rounds to 0 reads under 1%", () => {
	const noModel = agentRow({
		main: true,
		model: undefined,
		effort: undefined,
		runs: 1234,
		inputTokens: 1000,
		costUsd: 0.005,
	});
	const small = agentRow({
		subAgentType: "tester",
		costShare: 0.375,
		workingShare: 0.0004,
	});

	const rows = sectionRows({ agents: [noModel, small] }, "Agents");

	assert.deepEqual(rows, [
		["main", "no data", "1,234", "1,000", "under $0.01", "", "0 s", ""],
		[
			"tester",
			"claude-opus-5-5, medium",
			"1",
			"0",
			"$0.00",
			"38%",
			"0 s",
			"under 1%",
		],
	]);
});

test("a type of sub-agent that is the text main says that it is a sub-agent's type", () => {
	const row = agentRow({ subAgentType: "main" });

	const section = sectionOf(pageOf(emptyAnswer({ agents: [row] })), "Agents");

	assert.ok(
		section.includes(
			'<span class="mark violet">main</span> <span class="muted">a sub-agent\'s type</span>',
		),
	);
});

function faultsRow(more: Partial<FaultsByRowAnswer> = {}): FaultsByRowAnswer {
	return {
		countsAgainst: "developer",
		...OPUS,
		faultsCaught: 86,
		mixedFindings: 0,
		foundBy: [
			{ name: "reviewer", count: 84 },
			{ name: "tester", count: 2 },
		],
		...more,
	};
}

// The Found by cell of a section of faults caught: the share of each segment
// of its bar with its colour, and each mark with its count.
function foundByOf(section: string): { segments: string[]; chips: string[] } {
	const bar = captured(
		/<span class="fb-bar">([\s\S]*?)<\/span><span class="fb-chips">/,
		section,
	);
	const chips = captured(
		/<span class="fb-chips">([\s\S]*?)<\/span><\/td>/,
		section,
	);
	return {
		segments: [
			...bar.matchAll(/class="fb-seg (\w+)" style="flex: (\d+) /g),
		].map(([, colour, share]) => `${colour} ${share}`),
		chips: [
			...chips.matchAll(
				/<span class="fb-chip">([\s\S]*?)<\/span>(?=<span class="fb-chip">|$)/g,
			),
		].map(([, chip]) => textOf(chip ?? "")),
	};
}

test("a row of faults caught has each column, with Found by as one bar and each finder's mark and count", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ faultsBy: [faultsRow()] })),
		"Faults caught",
	);

	assert.deepEqual(
		rowsOf(section).map((row) => row.slice(0, 3)),
		[["developer", "claude-opus-5-5, medium", "86"]],
	);
	assert.deepEqual(foundByOf(section), {
		segments: ["amber 84", "green 2"],
		chips: ["reviewer 84", "tester 2"],
	});
});

test("the table of faults caught is as wide as it needs, and the others as wide as their panel", () => {
	const page = pageOf(
		emptyAnswer({ faultsBy: [faultsRow()], finders: [finderRow()] }),
	);

	assert.match(sectionOf(page, "Faults caught"), /<table class="fit">/);
	assert.doesNotMatch(sectionOf(page, "Finders"), /class="fit"/);
});

test("a row of faults caught with no model reads no data, with mixed findings says how many, and for human has an empty cell", () => {
	const rows = sectionRows(
		{
			faultsBy: [
				faultsRow({ model: undefined, effort: undefined }),
				faultsRow({ mixedFindings: 2 }),
				faultsRow({
					countsAgainst: "human",
					model: undefined,
					effort: undefined,
				}),
			],
		},
		"Faults caught",
	);

	assert.deepEqual(
		rows.map((row) => row[1]),
		["no data", "claude-opus-5-5, medium | 2 mixed", ""],
	);
});

function finderRow(more: Partial<FinderRowAnswer> = {}): FinderRowAnswer {
	return {
		foundBy: "reviewer",
		...OPUS,
		faultsFound: 3,
		findingsRejected: 1,
		findingsForLater: 0,
		mixedFindings: 0,
		...more,
	};
}

test("a row of finders has each column and the share rejected", () => {
	const rows = sectionRows({ finders: [finderRow()] }, "Finders");

	assert.deepEqual(rows, [
		["reviewer", "claude-opus-5-5, medium", "3", "1", "0", "25%"],
	]);
});

test("finders with no model, mixed, human and a small share rejected are written as faults caught are", () => {
	const rows = sectionRows(
		{
			finders: [
				finderRow({ model: undefined, effort: undefined }),
				finderRow({ mixedFindings: 2 }),
				finderRow({ foundBy: "human", model: undefined, effort: undefined }),
				finderRow({ faultsFound: 500, findingsRejected: 1 }),
				finderRow({ faultsFound: 0, findingsRejected: 0 }),
			],
		},
		"Finders",
	);

	assert.deepEqual(
		rows.map(([, model, , , , share]) => [model, share]),
		[
			["no data", "25%"],
			["claude-opus-5-5, medium | 2 mixed", "25%"],
			["", "25%"],
			["claude-opus-5-5, medium", "under 1%"],
			["claude-opus-5-5, medium", ""],
		],
	);
});

test("two finders of faults against one name are two marks of one cell, and the row has each column", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/items/AP-2/finding", {
		foundBy: "tester",
		countsAgainst: "developer",
		text: "Another fault.",
	});

	const section = sectionOf(await qualityPage(portal), "Faults caught");
	const rows = rowsOf(section);

	assert.deepEqual(foundByOf(section).chips, ["reviewer 1", "tester 1"]);
	assert.deepEqual(
		rows.map((row) => row.slice(0, 3)),
		[["developer", "no data", "2"]],
	);
});

test("a count of defects caused of a thousand or more has its thousands separated", () => {
	const rows = sectionRows(
		{ rows: [workRow({ defectsCaused: 1234 })] },
		"By kind of work, model and effort",
	);

	assert.equal(rows[0]?.[7], "1,234 | 617.00 per item");
});

test("a type of sub-agent that is the text sub-agent says that it is a sub-agent's type", () => {
	const row = agentRow({ subAgentType: "sub-agent" });

	const section = sectionOf(pageOf(emptyAnswer({ agents: [row] })), "Agents");

	assert.ok(
		section.includes(
			'<span class="mark grey">sub-agent</span> <span class="muted">a sub-agent\'s type</span>',
		),
	);
});

test("the faults caught and the finders of a project are in its rows, and the names are marks", async () => {
	const portal = await portalWithWork();

	const page = await qualityPage(portal);

	assert.deepEqual(rowsOf(sectionOf(page, "Finders")), [
		["reviewer", "no data", "1", "0", "0", "0%"],
		["tester", "no data", "0", "1", "0", "100%"],
	]);
	assert.ok(
		sectionOf(page, "Finders").includes(
			'<span class="mark amber">reviewer</span>',
		),
	);
});

function defectRow(more: Partial<DefectRowAnswer> = {}): DefectRowAnswer {
	return {
		id: "AP-2",
		title: "A held claim is not refused",
		status: "open",
		foundAt: "2026-12-04T11:00:00Z",
		time: { workingMs: 0 },
		...more,
	};
}

test("a defect that is not done and has no cause has its cause unknown, its model empty and a working time of 0 as no data", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "The second defect",
		description: "",
	});

	const rows = rowsOf(sectionOf(await qualityPage(portal), "Defects"));

	assert.deepEqual(rows[1], [
		"AP-4",
		"The second defect",
		"○open",
		"12:14:00",
		"unknown",
		"",
		"",
		"no data",
		"",
	]);
});

test("a defect done with a cause has the cause, its model, its lived time, its working time and its time to done", () => {
	const row = defectRow({
		status: "done",
		foundAt: "2026-12-03T11:00:00Z",
		time: {
			workingMs: 62 * MINUTE,
			livedMs: 90 * MINUTE,
			elapsedMs: 75 * MINUTE,
		},
		cause: "AP-1",
		causeTitle: "The first task",
		causeModel: "claude-opus-5-5",
		causeEffort: "medium",
	});

	const rows = sectionRows({ defects: [row] }, "Defects");

	assert.deepEqual(rows, [
		[
			"AP-2",
			"A held claim is not refused",
			"✓done",
			"2026-12-03 11:00:00",
			"AP-1 The first task",
			"claude-opus-5-5, medium",
			"1 h 30 min",
			"1 h 2 min",
			"1 h 15 min",
		],
	]);
});

test("the model of a cause that is mixed says so, and one with no model reads no data", () => {
	const mixed = defectRow({
		cause: "AP-1",
		causeTitle: "T",
		causeModel: "claude-opus-5-5",
		causeMixed: true,
	});
	const noModel = defectRow({ cause: "AP-1", causeTitle: "T" });

	const rows = sectionRows({ defects: [mixed, noModel] }, "Defects");

	assert.deepEqual(
		rows.map((row) => row[5]),
		["claude-opus-5-5 | mixed", "no data"],
	);
});

test("the id of a defect and its cause link to their Item pages, and its status is a pill and its row has a strip in its colour", () => {
	const row = defectRow({ status: "done", cause: "AP-1", causeTitle: "T" });

	const section = sectionOf(pageOf(emptyAnswer({ defects: [row] })), "Defects");

	for (const part of [
		'<a href="/projects/AP/items/AP-2">AP-2</a>',
		'<a href="/projects/AP/items/AP-1">AP-1</a> T',
		'<tr class="row-done">',
		'<td class="status-cell" data-sort-word="done"><span class="status-pill s-done"><span class="sym">✓</span>done</span></td>',
	]) {
		assert.ok(section.includes(part), part);
	}
});

test("a defect of a project is a row with its cause", async () => {
	const portal = await portalWithWork();

	const rows = rowsOf(sectionOf(await qualityPage(portal), "Defects"));

	assert.deepEqual(rows, [
		[
			"AP-3",
			"The first defect",
			"✓done",
			"12:00:00",
			"AP-1 The first task",
			"claude-haiku-5-5, medium",
			"",
			"2 min",
			"14 min",
		],
	]);
});
