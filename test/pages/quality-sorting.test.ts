import assert from "node:assert/strict";
import { test } from "node:test";
import type { RetrospectivesAnswer } from "../../src/pages/retrospectives-answer.ts";
import type {
	AgentRowAnswer,
	DefectRowAnswer,
	FaultsByItemRowAnswer,
	FinderRowAnswer,
	WorkItemRowAnswer,
} from "../../src/pages/totals-answer.ts";
import { Portal } from "../api/portal.ts";
import {
	emptyAnswer,
	NO_RETROSPECTIVES,
	pageOf,
	pageOfReading,
	partsOf,
	sectionOf,
} from "./quality-portals.ts";

// What each cell of a table is sorted by, as the page gives it: its data-sort,
// or "none" for a cell without one. A row that stays at the bottom is
// marked "bottom" in a cell of its own, before its cells.
function sortValuesOf(section: string): string[][] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(section)?.[1] ?? "";
	return body
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) => {
			const cells = [...row.matchAll(/<td([^>]*)>/g)].map(
				([, attributes]) =>
					/data-sort(?:-word)?="([^"]*)"/.exec(attributes ?? "")?.[1] ?? "none",
			);
			return /^\s*<tr data-bottom>/.test(row) ? ["bottom", ...cells] : cells;
		});
}

const OPUS = { model: "claude-opus-5-5", effort: "medium" };
const NO_TOKENS = {
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 0,
};
const MINUTE = 60_000;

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

test("a row of work items done is sorted by its kind as a word, and its counts, lengths and money as numbers", () => {
	const row = workRow({
		kind: "defect",
		inputTokens: 1_000,
		outputTokens: 500,
		costUsd: 12.64,
		workingMs: 76 * MINUTE,
		elapsedMs: 120 * MINUTE,
		defectsCaused: 1,
	});

	const section = sectionOf(
		pageOf(emptyAnswer({ rows: [row] })),
		"By kind of work, model and effort",
	);

	assert.deepEqual(sortValuesOf(section), [
		[
			"defect",
			"claude-opus-5-5, medium",
			"2",
			"1500",
			"12.64",
			`${76 * MINUTE}`,
			`${60 * MINUTE}`,
			"1",
		],
	]);
});

test("a row of work items done with no tokens and no working time has no value for tokens, money and working time", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ rows: [workRow({ model: undefined })] })),
		"By kind of work, model and effort",
	);

	assert.deepEqual(sortValuesOf(section), [
		["feature", "none", "2", "none", "none", "none", "0", "0"],
	]);
});

function agentRow(more: Partial<AgentRowAnswer> = {}): AgentRowAnswer {
	return { ...OPUS, runs: 1, ...NO_TOKENS, workingMs: 0, ...more };
}

test("a share is sorted as its percent, and a share under 1% as below 1", () => {
	const agents = [
		agentRow({ main: true, costShare: 0.375, workingShare: 0.004 }),
		agentRow({ subAgentType: "Developer" }),
	];

	const section = sectionOf(pageOf(emptyAnswer({ agents })), "Agents");

	assert.deepEqual(
		sortValuesOf(section).map((row) => [row[0], row[5], row[7]]),
		[
			["main", "38", "0.5"],
			["developer", "none", "none"],
		],
	);
});

function finderRow(more: Partial<FinderRowAnswer> = {}): FinderRowAnswer {
	return {
		foundBy: "Reviewer",
		...OPUS,
		faultsFound: 3,
		findingsRejected: 1,
		findingsForLater: 0,
		mixedFindings: 0,
		...more,
	};
}

test("a finder is sorted by its name as a lowercase word and its share rejected as a percent", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ finders: [finderRow()] })),
		"Finders",
	);

	assert.deepEqual(sortValuesOf(section), [
		["reviewer", "claude-opus-5-5, medium", "3", "1", "0", "25"],
	]);
});

test("a human finder has no model to sort by", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ finders: [finderRow({ foundBy: "human" })] })),
		"Finders",
	);

	assert.equal(sortValuesOf(section)[0]?.[1], "none");
});

function itemRow(
	more: Partial<FaultsByItemRowAnswer> = {},
): FaultsByItemRowAnswer {
	return {
		id: "AP-12",
		title: "The First Task",
		status: "done",
		doneAt: "2026-12-04T11:00:00Z",
		faults: [{ name: "developer", count: 2 }],
		findingsRejected: 1,
		findingsBefore: 0,
		...more,
	};
}

test("an id is sorted by its number, a title as a word and a time as the moment it is of", () => {
	const items = [itemRow(), itemRow({ id: "AP-9", doneAt: undefined })];

	const section = sectionOf(
		pageOf(emptyAnswer({ faultsByItem: items })),
		"Faults by work item",
	);

	assert.deepEqual(
		sortValuesOf(section)
			.slice(0, 2)
			.map((row) => row.slice(0, 3)),
		[
			["12", "the first task", `${Date.parse("2026-12-04T11:00:00Z")}`],
			["9", "the first task", `${Number.MAX_SAFE_INTEGER}`],
		],
	);
});

test("the row of sums of faults by work item stays at the bottom", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ faultsByItem: [itemRow()] })),
		"Faults by work item",
	);

	assert.equal(sortValuesOf(section).at(-1)?.[0], "bottom");
});

test("a time of the day of the page is sorted after a date before it", () => {
	const items = [
		itemRow({ doneAt: "2026-12-04T09:00:00Z" }),
		itemRow({ doneAt: "2026-12-03T23:00:00Z" }),
	];

	const section = sectionOf(
		pageOf(emptyAnswer({ faultsByItem: items })),
		"Faults by work item",
	);

	const [today, before] = sortValuesOf(section).map((row) => Number(row[2]));
	assert.ok((today ?? 0) > (before ?? 0));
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

test("a defect with no cause and no time has no value for its cause, its lengths and its model", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ defects: [defectRow()] })),
		"Defects",
	);

	assert.deepEqual(sortValuesOf(section), [
		[
			"2",
			"a held claim is not refused",
			"open",
			`${Date.parse("2026-12-04T11:00:00Z")}`,
			"none",
			"none",
			"none",
			"none",
			"none",
		],
	]);
});

test("a defect with a cause and its times is sorted by its cause's number and its lengths", () => {
	const defect = defectRow({
		cause: "AP-10",
		causeModel: "claude-opus-5-5",
		time: { workingMs: 4 * MINUTE, livedMs: 9 * MINUTE, elapsedMs: MINUTE },
	});

	const section = sectionOf(
		pageOf(emptyAnswer({ defects: [defect] })),
		"Defects",
	);

	assert.deepEqual(sortValuesOf(section)[0]?.slice(4), [
		"10",
		"claude-opus-5-5",
		`${9 * MINUTE}`,
		`${4 * MINUTE}`,
		`${MINUTE}`,
	]);
});

test("a word and a number are given in attributes of their own, so that a commit id of digits and one e is a word", () => {
	const page = pageOfReading({
		...READING,
		suggestions: READING.suggestions.map((suggestion) => ({
			...suggestion,
			commit: "1234e56890abcdef",
		})),
	});

	assert.ok(page.includes('data-sort-word="1234e56"'));
	assert.ok(!page.includes('data-sort="1234e56"'));
});

test("a work item not done is later than every time in the column Done", () => {
	const items = [
		itemRow({ id: "AP-9", doneAt: undefined, status: "started" }),
		itemRow(),
	];

	const section = sectionOf(
		pageOf(emptyAnswer({ faultsByItem: items })),
		"Faults by work item",
	);

	const [notDone, done] = sortValuesOf(section).map((row) => Number(row[2]));
	assert.ok((notDone ?? 0) > (done ?? 0));
});

test("a title with markup is escaped in its value", () => {
	const defect = defectRow({ title: 'A "<b>" & more' });

	const section = sectionOf(
		pageOf(emptyAnswer({ defects: [defect] })),
		"Defects",
	);

	assert.ok(
		section.includes('data-sort-word="a &quot;&lt;b&gt;&quot; &amp; more"'),
		section,
	);
});

const READING: RetrospectivesAnswer = {
	...NO_RETROSPECTIVES,
	retrospectives: [
		{
			number: 2,
			item: "AP-30",
			session: 4,
			startedAt: "2026-12-04T12:00:00Z",
			status: "done",
		},
	],
	suggestions: [
		{
			number: 3,
			retrospective: 2,
			kindName: "A Rule",
			text: "Change It.",
			state: "in-effect",
			commit: "ABCDEF1234567890",
			figure: {
				before: { workItems: 4, findings: 2 },
				after: { workItems: 0, findings: 0, unsorted: 0 },
			},
		},
	],
	kinds: [
		{
			number: 1,
			name: "A Rule",
			belongs: "Gaps",
			faultsCaught: 5,
			findingsRejected: 2,
		},
	],
};

test("a retrospective is sorted by its numbers and its status, and a summary that is none has no value", () => {
	const page = pageOfReading(READING);

	const table = partsOf(
		sectionOf(page, "Retrospectives"),
		"Suggestions",
	).before;

	assert.deepEqual(sortValuesOf(table), [
		["2", "30", "4", `${Date.parse("2026-12-04T12:00:00Z")}`, "done", "none"],
	]);
});

test("a suggestion is sorted by its number, its words, its commit and the rates before and after, and a rate on no work item has no value", () => {
	const page = pageOfReading(READING);
	const section = sectionOf(page, "Retrospectives");

	const suggestions = partsOf(
		partsOf(section, "Suggestions").from,
		"Kinds of fault",
	).before;

	assert.deepEqual(sortValuesOf(suggestions), [
		["3", "change it.", "a rule", "2", "in effect", "abcdef1", "0.5", "none"],
	]);
});

test("the kinds of fault are sorted by their words and counts, and their sums stay at the bottom", () => {
	const page = pageOfReading(READING);
	const section = sectionOf(page, "Retrospectives");

	const kinds = partsOf(section, "Kinds of fault").from;

	assert.deepEqual(sortValuesOf(kinds), [
		["a rule", "gaps", "5", "2"],
		["bottom", "none", "none", "none", "none"],
	]);
});

test("a week is sorted by its start, and its figures as numbers", () => {
	const week = {
		startsAt: "2026-11-30T00:00:00Z",
		...NO_TOKENS,
		inputTokens: 700,
		costUsd: 1.5,
		workingMs: MINUTE,
		waitingMs: 2 * MINUTE,
		defectsFound: 3,
		faultsCaught: 4,
	};

	const section = sectionOf(pageOf(emptyAnswer({ weeks: [week] })), "Trends");

	assert.deepEqual(sortValuesOf(section), [
		[
			`${Date.parse("2026-11-30T00:00:00Z")}`,
			"700",
			"1.5",
			`${MINUTE}`,
			`${2 * MINUTE}`,
			"3",
			"4",
		],
	]);
});

test("the Quality page carries the sorting script, and the Project page does not", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const quality = await portal.getPage("/projects/AP/totals");
	const project = await portal.getPage("/projects/AP");

	assert.ok(quality.text.includes("makeTablesSortable"));
	assert.ok(!project.text.includes("makeTablesSortable"));
	assert.ok(!project.text.includes("data-sort"));
});
