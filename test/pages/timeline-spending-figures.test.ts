import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import type {
	TimelineProjectSpendingAnswer,
	TimelineSessionAnswer,
	TimelineSpendingAnswer,
} from "../../src/pages/timeline-answer.ts";
import {
	AS_OF,
	firstElementOf,
	laneOf,
	NO_SPENDING,
	renderedTimeline,
	spendingOf,
	timelineOf,
} from "./timeline-fixtures.ts";

const SEVEN_REQUESTS: TimelineSpendingAnswer = {
	costUsd: 2.67,
	outputTokens: 23_604,
	requests: 7,
};

// The largest figure of a panel with one lane whose session has made a
// request, and the project's spending given.
function largestFigureOf(
	spending: TimelineProjectSpendingAnswer,
	lane: TimelineSessionAnswer = laneOf({ spending: spendingOf(0) }),
): string {
	const markup = renderedTimeline(timelineOf([lane], { spending }));
	return /<span class="sp-now.*?(?=<\/div>)/.exec(markup)?.[0] ?? "";
}

function titleOf(markup: string): string | undefined {
	return /^<[^>]* title="([^"]*)"/.exec(markup)?.[1];
}

function textOf(markup: string): string {
	return plainTextOf(new Html(markup));
}

// The figure at the end of a lane's head.
function laneFigureOf(lane: TimelineSessionAnswer): string {
	const markup = renderedTimeline(timelineOf([lane]));
	return (
		/<span class="sp-rate[^>]*>.*?<\/span>(?=<\/div>)/.exec(markup)?.[0] ?? ""
	);
}

test("the largest figure reads the money and the output tokens of now, the money marked as an estimate", () => {
	const figure = largestFigureOf({ now: SEVEN_REQUESTS, trace: [] });

	assert.equal(
		textOf(figure),
		"Spending now $2.67 a minute (estimate)·23,604 output tokens a minute",
	);
	assert.match(figure, /<strong>\$2\.67<\/strong>/);
	assert.match(figure, /<span class="sp-out">23,604<\/span>/);
});

test("the largest figure stands in the row of the two switches, after them", () => {
	const markup = renderedTimeline(
		timelineOf([laneOf({ spending: spendingOf(1) })], {
			spending: { now: spendingOf(1), trace: [] },
		}),
	);

	assert.match(
		markup,
		/<div class="tl-top"><span>The last<span class="tl-windows">.*<\/span><span class="sp-now"[^\n]*<\/span><\/div>\n<div class="tl-row tl-axis">/,
	);
});

test("under the pointer the largest figure says what it counts, with its count of model requests", () => {
	const figure = largestFigureOf({ now: SEVEN_REQUESTS, trace: [] });

	assert.equal(
		titleOf(figure),
		"The estimated money and the output tokens of the 7 model requests made in the last 60 seconds, by every session of the project and its sub-agents.",
	);
});

test("with one model request the largest figure says it in the singular", () => {
	const figure = largestFigureOf({ now: spendingOf(0.4), trace: [] });

	assert.equal(
		titleOf(figure),
		"The estimated money and the output tokens of the 1 model request made in the last 60 seconds, by every session of the project and its sub-agents.",
	);
});

test("with no request in the last 60 seconds the largest figure reads nothing spent, and says so under the pointer", () => {
	const figure = largestFigureOf({
		now: { costUsd: 0, outputTokens: 0, requests: 0 },
		trace: [{ at: "2026-12-04T11:59:00Z", ...spendingOf(1) }],
	});

	assert.equal(
		textOf(figure),
		"Spending now $0.00 a minute (estimate)·0 output tokens a minute",
	);
	assert.equal(
		titleOf(figure),
		"No model request was made in the last 60 seconds.",
	);
});

test("a figure of less than a cent that is not zero reads under $0.01", () => {
	const figure = largestFigureOf({ now: spendingOf(0.004), trace: [] });

	assert.match(textOf(figure), /^Spending now under \$0\.01 a minute/);
});

test("when nothing is known the largest figure reads no data, muted, with nothing under the pointer", () => {
	const figure = largestFigureOf(NO_SPENDING, laneOf());

	assert.equal(
		figure,
		'<span class="sp-now muted">Spending now: no data</span>',
	);
});

test("a lane whose session has made a request makes the spending known, at nothing", () => {
	const figure = largestFigureOf(NO_SPENDING);

	assert.match(textOf(figure), /^Spending now \$0\.00 a minute/);
});

test("a lane's head ends with its session's money a minute", () => {
	const figure = laneFigureOf(laneOf({ spending: spendingOf(1.02) }));

	assert.equal(textOf(figure), "$1.02 a minute");
	assert.match(figure, /^<span class="sp-rate muted"/);
	assert.match(figure, /<strong>\$1\.02<\/strong>/);
});

test("under the pointer a lane's figure says its money as an estimate, its output tokens and its model requests", () => {
	const spending = { costUsd: 1.02, outputTokens: 2_300, requests: 3 };

	const figure = laneFigureOf(laneOf({ spending }));

	assert.equal(
		titleOf(figure),
		"$1.02 a minute (estimate) · 2,300 output tokens a minute · 3 model requests, in the last 60 seconds",
	);
});

test("a lane's figure of nothing is muted", () => {
	const figure = laneFigureOf(
		laneOf({ spending: { costUsd: 0, outputTokens: 0, requests: 0 } }),
	);

	assert.equal(textOf(figure), "$0.00 a minute");
	assert.match(figure, /^<span class="sp-rate muted sp-none"/);
	assert.equal(
		titleOf(figure),
		"$0.00 a minute (estimate) · 0 output tokens a minute · 0 model requests, in the last 60 seconds",
	);
});

test("a lane's figure of less than a cent reads under $0.01 and is not muted", () => {
	const figure = laneFigureOf(laneOf({ spending: spendingOf(0.003) }));

	assert.equal(textOf(figure), "under $0.01 a minute");
	assert.doesNotMatch(figure, /sp-none/);
});

test("a lane whose session has made no model request reads no data, muted, and says why under the pointer", () => {
	const figure = laneFigureOf(laneOf());

	assert.equal(
		figure,
		'<span class="sp-rate muted" title="No model request of this session is recorded yet.">no data</span>',
	);
});

test("a lane's figure stands after how long the work item is held", () => {
	const markup = renderedTimeline(
		timelineOf([laneOf({ spending: spendingOf(1) })]),
	);

	assert.match(
		markup,
		/<span class="tl-held muted">held for 44 min<\/span><span class="sp-rate[^>]*><strong>\$1\.00<\/strong> a minute<\/span><\/div>/,
	);
});

test("a lane's figure stands after the question that waits when the session holds nothing", () => {
	const lane = laneOf({
		item: undefined,
		heldSince: undefined,
		spending: spendingOf(1),
		questions: [{ number: 47, text: "Which?", askedAt: AS_OF, state: "open" }],
	});

	const markup = renderedTimeline(timelineOf([lane]));

	assert.match(
		markup,
		/waits for your answer, for 0 s<\/button><\/span><span class="tl-you"><\/span><span class="tl-ctx"><\/span><span class="tl-held"><\/span><span class="sp-rate[^>]*><strong>\$1\.00<\/strong> a minute<\/span><\/div>/,
	);
});

test("a lane's figure stands alone at the right after holds nothing", () => {
	const lane = laneOf({
		item: undefined,
		heldSince: undefined,
		spending: spendingOf(1),
	});

	const markup = renderedTimeline(timelineOf([lane]));

	assert.match(
		markup,
		/<span class="muted">holds nothing<\/span>(?:<span class="[^"]*"[^>]*><\/span>)*<span class="sp-rate[^>]*><strong>\$1\.00<\/strong> a minute<\/span><\/div>/,
	);
});

test("the legend's first entry is the spending, with a piece of the trace", () => {
	const markup = renderedTimeline(timelineOf([laneOf()]));

	assert.match(
		markup,
		/<div class="tl-legend muted"><span><span class="sp-swatch"><\/span>spending: the estimated money of the model requests of the 60 seconds before, as money a minute<\/span><span>/,
	);
});

test("the speedometer is shown with every choice of the two switches", () => {
	const answer = timelineOf([laneOf({ spending: spendingOf(1) })], {
		minutes: 30,
		spending: { now: spendingOf(1), trace: [] },
	});

	const markup = renderedTimeline(answer, {
		minutes: "30",
		modelsHidden: true,
	});

	assert.equal(firstElementOf(markup, "sp-now").classes, "sp-now");
	assert.match(markup, /<div class="tl-row sp-row">/);
	assert.match(markup, /<span class="sp-rate muted"/);
});

test("with no live session the panel has nothing of the speedometer", () => {
	const markup = renderedTimeline(
		timelineOf([], { spending: { now: spendingOf(1), trace: [] } }),
	);

	assert.doesNotMatch(markup, /sp-|Spending/);
});
