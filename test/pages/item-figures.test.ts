import assert from "node:assert/strict";
import { test } from "node:test";
import type { PricedUsageTotal } from "../../src/pages/activity-answer.ts";
import type {
	FindingAnswer,
	ItemAnswer,
	RunOnWorkItem,
} from "../../src/pages/item-answer.ts";
import { itemFigures } from "../../src/pages/item-figures.ts";
import { itemAnswer, noon } from "./item-answers.ts";

const claimHeld = { session: 1, beganAt: noon };

const usage: PricedUsageTotal = {
	model: "claude-opus-5-5",
	inputTokens: 1000,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 1.5,
};

const runOfMain: RunOnWorkItem = {
	session: 1,
	startedAt: noon,
	usage: [usage],
	workingMs: 60_000,
};

function figuresOf(fields: Partial<ItemAnswer>): string {
	return itemFigures(itemAnswer({ claims: [claimHeld], ...fields })).toString();
}

// The words of each figure, in their order.
function wordsOf(figures: string): string[] {
	return [...figures.matchAll(/<span class="muted">([^<]*)<\/span>/g)].map(
		([, words]) => words ?? "",
	);
}

function finding(fields: Partial<FindingAnswer>): FindingAnswer {
	return {
		number: 1,
		at: noon,
		actor: { kind: "session", session: 1 },
		foundBy: "reviewer",
		text: "A fault.",
		...fields,
	};
}

test("a work item never claimed has no row of figures", () => {
	const figures = itemFigures(itemAnswer({})).toString();

	assert.equal(figures, "");
});

test("each figure is a large number over its words, muted", () => {
	const figures = figuresOf({
		runs: [runOfMain],
		time: { workingMs: 60_000, waitingMs: 0 },
	});

	assert.match(
		figures,
		/<div class="item-figure"><span class="figure-number">1 min<\/span> <span class="muted">working time<\/span><\/div>/,
	);
});

test("a work item claimed with no runs reads no data for its working time and its cost", () => {
	const figures = figuresOf({});

	assert.match(
		figures,
		/"figure-number">no data<\/span> <span class="muted">working time</,
	);
	assert.match(
		figures,
		/"figure-number">no data<\/span> <span class="muted">cost \(estimate\)</,
	);
});

test("the cost is the total money of the runs", () => {
	const figures = figuresOf({ runs: [runOfMain, runOfMain] });

	assert.match(
		figures,
		/"figure-number">\$3\.00<\/span> <span class="muted">cost \(estimate\)</,
	);
});

test("a work item that is not done has no elapsed figure", () => {
	const figures = figuresOf({});

	assert.deepEqual(wordsOf(figures), [
		"working time",
		"cost (estimate)",
		"faults found",
	]);
});

test("the figures stand in their order: working time, elapsed, cost, faults, rework", () => {
	const figures = figuresOf({
		time: { workingMs: 0, waitingMs: 0, elapsedMs: 120_000 },
		rework: { usage: [usage], workingMs: 0 },
	});

	assert.deepEqual(wordsOf(figures), [
		"working time",
		"elapsed",
		"cost (estimate)",
		"faults found",
		"rework, at least (estimate)",
	]);
});

test("the elapsed figure is the elapsed time as Time writes it", () => {
	const figures = figuresOf({
		time: { workingMs: 0, waitingMs: 0, elapsedMs: 120_000 },
	});

	assert.match(
		figures,
		/"figure-number">2 min<\/span> <span class="muted">elapsed</,
	);
});

test("no fault reads 0 faults found, in the colour of text", () => {
	const figures = figuresOf({});

	assert.match(
		figures,
		/"figure-number">0<\/span> <span class="muted">faults found</,
	);
});

test("one fault reads fault found, in red", () => {
	const figures = figuresOf({ findings: [finding({ countsAgainst: "main" })] });

	assert.match(
		figures,
		/"figure-number"><span class="red">1<\/span><\/span> <span class="muted">fault found</,
	);
});

test("several faults read faults found, in red", () => {
	const figures = figuresOf({
		findings: [
			finding({ countsAgainst: "main" }),
			finding({ countsAgainst: "developer" }),
		],
	});

	assert.match(
		figures,
		/"figure-number"><span class="red">2<\/span><\/span> <span class="muted">faults found</,
	);
});

test("a rejected finding is not counted as a fault", () => {
	const figures = figuresOf({
		findings: [finding({ countsAgainst: "main" }), finding({ rejected: true })],
	});

	assert.match(
		figures,
		/<span class="red">1<\/span><\/span> <span class="muted">fault found</,
	);
});

test("rework with usage has a figure of its money", () => {
	const figures = figuresOf({ rework: { usage: [usage], workingMs: 0 } });

	assert.match(
		figures,
		/"figure-number">\$1\.50<\/span> <span class="muted">rework, at least \(estimate\)</,
	);
});

test("rework with no usage has no figure, even with working time", () => {
	const figures = figuresOf({ rework: { usage: [], workingMs: 60_000 } });

	assert.doesNotMatch(figures, /rework/);
});
