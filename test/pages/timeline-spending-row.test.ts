import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import type {
	TimelineProjectSpendingAnswer,
	TimelineSessionAnswer,
} from "../../src/pages/timeline-answer.ts";
import {
	elementsOf,
	laneOf,
	NO_SPENDING,
	renderedTimeline,
	spendingOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// Two seconds after a step's start, so that the window's first moment stands
// left of the edge and its last before the right edge.
const OFF_STEP = "2026-12-04T12:00:02Z";

// The row "spending" of a panel of 2 minutes as of the time given.
function rowOf(
	spending: TimelineProjectSpendingAnswer,
	{
		asOf = OFF_STEP,
		lanes = [laneOf({ spending: spendingOf(0) })],
	}: { asOf?: string; lanes?: readonly TimelineSessionAnswer[] } = {},
): string {
	const markup = renderedTimeline(timelineOf(lanes, { asOf, spending }));
	return /<div class="tl-row sp-row">.*/.exec(markup)?.[0] ?? "";
}

type Point = { readonly x: string; readonly y: string };

function pointsOf(row: string, className: "sp-line" | "sp-area"): Point[] {
	const points = new RegExp(`class="${className}" points="([^"]*)"`).exec(
		row,
	)?.[1];
	return (points ?? "").split(" ").map((point) => {
		const [x = "", y = ""] = point.split(",");
		return { x, y };
	});
}

// The height of the line at the place given, as the drawing writes them.
function heightAt(row: string, place: string): string[] {
	return pointsOf(row, "sp-line")
		.filter(({ x }) => x === place)
		.map(({ y }) => y);
}

// The places and widths are written with three decimals, so a place and the
// end of the area before it may differ in their last.
const ROUNDING = 0.0015;

type Hit = {
	readonly x: number;
	readonly width: number;
	readonly title: string;
};

function hitsOf(row: string): Hit[] {
	return [
		...row.matchAll(
			/<rect class="sp-hit" x="([^"]*)" y="0" width="([^"]*)" height="30"><title>([^<]*)<\/title><\/rect>/g,
		),
	].map(([, x, width, title]) => ({
		x: Number(x),
		width: Number(width),
		title: title ?? "",
	}));
}

function labelOf(row: string): string {
	const label = /<div class="tl-label muted">(.*?)<\/div>/.exec(row)?.[1];
	return plainTextOf(new Html(label ?? ""));
}

function rightOf(row: string): string {
	return /<div class="tl-last[^"]*"[^>]*>.*?<\/div>/.exec(row)?.[0] ?? "";
}

function momentOf(at: string, costUsd: number) {
	return { at, ...spendingOf(costUsd) };
}

test("the trace has a point at the start of each step of the window, then now at the right edge and 20 seconds past it", () => {
	const row = rowOf({ now: spendingOf(1), trace: [] });

	const places = pointsOf(row, "sp-line").map(({ x }) => x);

	assert.equal(places.length, 27);
	assert.deepEqual(places.slice(0, 2), ["-1.667", "2.500"]);
	assert.deepEqual(places.slice(-3), ["98.333", "100.000", "116.667"]);
});

test("a moment with an entry stands at its money, and one with none at 0, between two that have one too", () => {
	const row = rowOf({
		now: spendingOf(0.5),
		trace: [
			momentOf("2026-12-04T11:59:00Z", 0.5),
			momentOf("2026-12-04T11:59:10Z", 0.5),
		],
	});

	assert.deepEqual(heightAt(row, "48.333"), ["2.22"]);
	assert.deepEqual(heightAt(row, "52.500"), ["30.00"]);
	assert.deepEqual(heightAt(row, "56.667"), ["2.22"]);
});

test("the top is the highest money of the trace and of now, and 8% more", () => {
	const row = rowOf({
		now: spendingOf(0.5),
		trace: [momentOf("2026-12-04T11:59:00Z", 2.7)],
	});

	assert.deepEqual(heightAt(row, "48.333"), ["2.22"]);
	assert.deepEqual(heightAt(row, "100.000"), ["24.86"]);
});

test("the top is never lower than $0.10 a minute and 8% more, so that a quiet stretch does not draw as a busy one", () => {
	const row = rowOf({ now: spendingOf(0.05), trace: [] });

	assert.deepEqual(heightAt(row, "100.000"), ["16.11"]);
});

test("past the right edge the trace goes on level at the money of now, and its ground is filled down to 0 at both ends", () => {
	const row = rowOf({
		now: spendingOf(0.5),
		trace: [momentOf("2026-12-04T11:58:00Z", 0.25)],
	});

	const area = pointsOf(row, "sp-area");

	assert.deepEqual(pointsOf(row, "sp-line").slice(-2), [
		{ x: "100.000", y: "2.22" },
		{ x: "116.667", y: "2.22" },
	]);
	assert.deepEqual(area.at(0), { x: "-1.667", y: "30.00" });
	assert.deepEqual(area.at(1), { x: "-1.667", y: "16.11" });
	assert.deepEqual(area.at(-1), { x: "116.667", y: "30.00" });
});

test("an entry of the trace at asOf itself is drawn once, as now", () => {
	const row = rowOf(
		{
			now: spendingOf(0.5),
			trace: [momentOf("2026-12-04T12:00:00Z", 0.5)],
		},
		{ asOf: "2026-12-04T12:00:00Z" },
	);

	assert.deepEqual(heightAt(row, "100.000"), ["2.22"]);
	assert.equal(
		hitsOf(row).filter(({ title }) => title.startsWith("12:00:00")).length,
		1,
	);
});

test("under the pointer a moment says its clock time, its money as an estimate, its output tokens and its model requests", () => {
	const row = rowOf({
		now: spendingOf(1),
		trace: [
			{
				at: "2026-12-04T11:59:00Z",
				costUsd: 0.45,
				outputTokens: 5_800,
				requests: 7,
			},
		],
	});

	assert.ok(
		hitsOf(row).some(
			({ title }) =>
				title ===
				"11:59:00 · $0.45 a minute (estimate) · 5,800 output tokens a minute · 7 model requests",
		),
	);
});

test("a moment of one model request says it in the singular", () => {
	const row = rowOf({
		now: spendingOf(1),
		trace: [momentOf("2026-12-04T11:59:00Z", 0.005)],
	});

	assert.ok(
		hitsOf(row).some(
			({ title }) =>
				title ===
				"11:59:00 · under $0.01 a minute (estimate) · 0 output tokens a minute · 1 model request",
		),
	);
});

test("a moment with no entry says it spent nothing, and now says it with the clock time of asOf", () => {
	const row = rowOf({ now: spendingOf(1), trace: [] });

	const titles = hitsOf(row).map(({ title }) => title);

	assert.equal(
		titles.at(0),
		"11:58:00 · $0.00 a minute (estimate) · 0 output tokens a minute · 0 model requests",
	);
	assert.equal(
		titles.at(-1),
		"12:00:02 · $1.00 a minute (estimate) · 0 output tokens a minute · 1 model request",
	);
});

test("the pointer finds each point from halfway to the one before it to halfway to the next, and nothing past the right edge", () => {
	const hits = hitsOf(rowOf({ now: spendingOf(1), trace: [] }));

	const first = hits.at(0);
	const now = hits.at(-1);
	assert.equal(first?.x, -3.75);
	assert.equal(first?.width, 4.167);
	assert.equal(now?.x, 99.167);
	assert.equal(now?.width, 0.833);
	hits.slice(1).forEach((hit, index) => {
		const before = hits[index] as Hit;
		assert.ok(Math.abs(before.x + before.width - hit.x) <= ROUNDING);
	});
});

test("the trace has the thin lines of the clock times through it", () => {
	const row = rowOf({ now: spendingOf(1), trace: [] });

	assert.equal(elementsOf(row, "tl-tick").length, 4);
});

test("the label says the highest money of the window, the first entry counted when it stands left of the edge", () => {
	const row = rowOf({
		now: spendingOf(2.67),
		trace: [momentOf("2026-12-04T11:58:00Z", 2.98)],
	});

	assert.equal(labelOf(row), "spendingat most $2.98 a minute");
});

test("the label writes a highest money of less than a cent as under $0.01", () => {
	const row = rowOf({
		now: spendingOf(0.003),
		trace: [momentOf("2026-12-04T11:59:00Z", 0.004)],
	});

	assert.equal(labelOf(row), "spendingat most under $0.01 a minute");
});

test("on the right the row has the money of now, with what the largest figure says under the pointer", () => {
	const row = rowOf({
		now: { costUsd: 2.67, outputTokens: 23_604, requests: 7 },
		trace: [],
	});

	const right = rightOf(row);

	assert.equal(plainTextOf(new Html(right)), "$2.67 a min");
	assert.match(
		right,
		/title="The estimated money and the output tokens of the 7 model requests made in the last 60 seconds, by every session of the project and its sub-agents\."/,
	);
});

test("on the right a money of less than a cent reads under $0.01 alone, and says under the pointer what the largest figure says", () => {
	const row = rowOf({ now: spendingOf(0.004), trace: [] });

	const right = rightOf(row);

	assert.equal(plainTextOf(new Html(right)), "under $0.01");
	assert.match(
		right,
		/title="The estimated money and the output tokens of the 1 model request made in the last 60 seconds, by every session of the project and its sub-agents\."/,
	);
});

test("on the right, with nothing spent in the last 60 seconds, the pointer says no model request was made", () => {
	const row = rowOf({
		now: { costUsd: 0, outputTokens: 0, requests: 0 },
		trace: [momentOf("2026-12-04T11:59:00Z", 1)],
	});

	const right = rightOf(row);

	assert.equal(plainTextOf(new Html(right)), "$0.00 a min");
	assert.match(
		right,
		/title="No model request was made in the last 60 seconds\."/,
	);
});

test("the row stands under the clock times and above the first lane", () => {
	const markup = renderedTimeline(
		timelineOf([laneOf({ spending: spendingOf(1) })], {
			spending: { now: spendingOf(1), trace: [] },
		}),
	);

	assert.match(
		markup,
		/<div class="tl-row tl-axis">.*\n<div class="tl-row sp-row">.*\n<div class="tl-lane">/,
	);
});

test("when nothing is known the row has its label alone, no trace, and no data on the right", () => {
	const row = rowOf(NO_SPENDING, { lanes: [laneOf()] });

	assert.equal(labelOf(row), "spending");
	assert.doesNotMatch(row, /sp-trace|sp-base|sp-peak/);
	assert.equal(
		rightOf(row),
		'<div class="tl-last"><span class="muted">no data</span></div>',
	);
});

test("when only a lane's session has made a request, the trace is drawn at 0", () => {
	const row = rowOf(NO_SPENDING);

	assert.equal(labelOf(row), "spendingat most $0.00 a minute");
	assert.deepEqual(
		[...new Set(pointsOf(row, "sp-line").map(({ y }) => y))],
		["30.00"],
	);
	assert.equal(plainTextOf(new Html(rightOf(row))), "$0.00 a min");
});
