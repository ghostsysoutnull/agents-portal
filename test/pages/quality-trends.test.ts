import assert from "node:assert/strict";
import { test } from "node:test";
import type { WeekAnswer } from "../../src/pages/totals-answer.ts";
import {
	afterMarker,
	captured,
	emptyAnswer,
	pageOf,
	portalWithWork,
	qualityPage,
	rowsOf,
	sectionOf,
	subHeadOf,
	textOf,
	WEEK_OF_NOTHING,
} from "./quality-portals.ts";

const MINUTE = 60_000;
const SOMETHING = {
	inputTokens: 1,
	workingMs: 1,
	defectsFound: 1,
};

function week(startsAt: string, more: Partial<WeekAnswer> = {}): WeekAnswer {
	return { ...WEEK_OF_NOTHING, startsAt, ...more };
}

// The part of the Trends section of one chart, from its heading to the next.
function chartOf(page: string, heading: string): string {
	const chart = afterMarker(page, subHeadOf(heading));
	return chart.slice(0, chart.indexOf("</section>"));
}

// Each bar of a chart: its height, as written in its style, and what it says.
function barsOf(chart: string): string[][] {
	return [...chart.matchAll(/style="height: ([^"]*)" title="([^"]*)"/g)].map(
		([, height, says]) => [height ?? "", says ?? ""],
	);
}

function datesOf(chart: string): string[] {
	return [...chart.matchAll(/<div class="chart-date muted">([^<]*)</g)].map(
		([, date]) => date ?? "",
	);
}

test("the charts of a project with one week have one place each, and the bars and the scale of the record", async () => {
	const portal = await portalWithWork();

	const page = await qualityPage(portal);

	assert.deepEqual(barsOf(chartOf(page, "Time")), [
		["100%", "Week of 2026-11-30: 6 min working"],
		["83.3%", "Week of 2026-11-30: 5 min waiting"],
	]);
	assert.match(chartOf(page, "Time"), /The tallest bar is 6 min\./);
});

test("the charts of three weeks have a place for each, the oldest at the left, with its date under it", () => {
	const weeks = [
		week("2026-11-16T00:00:00Z", SOMETHING),
		week("2026-11-23T00:00:00Z", SOMETHING),
		week("2026-11-30T00:00:00Z", SOMETHING),
	];

	const page = pageOf(emptyAnswer({ weeks }));

	for (const heading of ["Tokens", "Time", "Defects and faults"]) {
		assert.deepEqual(
			datesOf(chartOf(page, heading)),
			["2026-11-16", "2026-11-23", "2026-11-30"],
			heading,
		);
	}
});

test("a week with nothing between two has its place and bars of 0%", () => {
	const weeks = [
		week("2026-11-16T00:00:00Z", { inputTokens: 100 }),
		week("2026-11-23T00:00:00Z"),
		week("2026-11-30T00:00:00Z", { inputTokens: 100 }),
	];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Tokens");

	assert.deepEqual(
		barsOf(chart).map(([height]) => height),
		["100%", "0%", "100%"],
	);
});

test("a bar's height is its figure over the tallest bar of the chart, to a tenth, with no decimal of 0", () => {
	const weeks = [
		week("2026-11-16T00:00:00Z", { inputTokens: 4 }),
		week("2026-11-23T00:00:00Z", { inputTokens: 3 }),
		week("2026-11-30T00:00:00Z", { inputTokens: 8 }),
	];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Tokens");

	assert.deepEqual(
		barsOf(chart).map(([height]) => height),
		["50%", "37.5%", "100%"],
	);
});

test("a small figure beside a large one has a bar of 1% at least", () => {
	const weeks = [
		week("2026-11-23T00:00:00Z", { inputTokens: 1 }),
		week("2026-11-30T00:00:00Z", { inputTokens: 100_000 }),
	];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Tokens");

	assert.deepEqual(
		barsOf(chart).map(([height]) => height),
		["1%", "100%"],
	);
});

test("the tallest bar of a chart may be of its second kind, and it sets the height of the first", () => {
	const weeks = [
		week("2026-11-30T00:00:00Z", {
			workingMs: 30 * MINUTE,
			waitingMs: 60 * MINUTE,
		}),
	];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Time");

	assert.deepEqual(
		barsOf(chart).map(([height]) => height),
		["50%", "100%"],
	);
	assert.match(chart, /The tallest bar is 1 h 0 min\./);
});

test("each kind of bar says its week and its figure under the pointer", () => {
	const weeks = [
		week("2026-11-30T00:00:00Z", {
			inputTokens: 578_727_487,
			workingMs: 47_160_000,
			waitingMs: 8_760_000,
			defectsFound: 18,
			faultsCaught: 492,
		}),
	];

	const page = pageOf(emptyAnswer({ weeks }));

	assert.deepEqual(
		["Tokens", "Time", "Defects and faults"].flatMap((heading) =>
			barsOf(chartOf(page, heading)).map(([, says]) => says),
		),
		[
			"Week of 2026-11-30: 578,727,487 tokens",
			"Week of 2026-11-30: 13 h 6 min working",
			"Week of 2026-11-30: 2 h 26 min waiting",
			"Week of 2026-11-30: 18 defects found",
			"Week of 2026-11-30: 492 faults caught",
		],
	);
});

test("a defect found and a fault caught say it in the singular for one", () => {
	const weeks = [
		week("2026-11-30T00:00:00Z", { defectsFound: 1, faultsCaught: 1 }),
	];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Defects and faults");

	assert.deepEqual(
		barsOf(chart).map(([, says]) => says),
		[
			"Week of 2026-11-30: 1 defect found",
			"Week of 2026-11-30: 1 fault caught",
		],
	);
});

test("each chart says its scale under its heading", () => {
	const weeks = [
		week("2026-11-30T00:00:00Z", {
			inputTokens: 578_727_487,
			workingMs: 47_160_000,
			waitingMs: 8_760_000,
			defectsFound: 18,
			faultsCaught: 492,
		}),
	];

	const page = pageOf(emptyAnswer({ weeks }));

	assert.deepEqual(
		["Tokens", "Time", "Defects and faults"].map(
			(heading) => /The tallest bar is [^<]*/.exec(chartOf(page, heading))?.[0],
		),
		[
			"The tallest bar is 578,727,487 tokens.",
			"The tallest bar is 13 h 6 min.",
			"The tallest bar is 492.",
		],
	);
});

test("a chart of two kinds has a legend with a colour and a word for each kind, and the chart of one has none", () => {
	const weeks = [
		week("2026-11-30T00:00:00Z", {
			inputTokens: 1,
			workingMs: 1,
			defectsFound: 1,
		}),
	];

	const page = pageOf(emptyAnswer({ weeks }));

	assert.deepEqual(
		["Tokens", "Time", "Defects and faults"].map((heading) =>
			[
				...chartOf(page, heading).matchAll(
					/<span class="swatch ([^"]*)"><\/span> ([^<]*)</g,
				),
			].map(([, colour, word]) => `${colour} ${word}`),
		),
		[
			[],
			["chart-first working", "chart-second waiting"],
			["chart-first defects found", "chart-second faults caught"],
		],
	);
});

test("a chart with every figure at 0 has its heading and the line for nothing, with no bars, no scale and no legend", () => {
	const weeks = [week("2026-11-30T00:00:00Z", { inputTokens: 5 })];

	const chart = chartOf(pageOf(emptyAnswer({ weeks })), "Defects and faults");

	assert.equal(textOf(chart), "Nothing in this period.");
});

test("the week's date is the date of its start in the page's time zone", () => {
	const weeks = [week("2026-11-29T15:00:00Z", SOMETHING)];

	const page = pageOf(emptyAnswer({ weeks }), "Asia/Tokyo");

	assert.deepEqual(datesOf(chartOf(page, "Tokens")), ["2026-11-30"]);
});

test("the table of the weeks has a row for each week, the oldest first", () => {
	const weeks = [
		week("2026-11-23T00:00:00Z", {
			inputTokens: 1234,
			costUsd: 0.5,
			workingMs: MINUTE,
			waitingMs: 2 * MINUTE,
			defectsFound: 1,
			faultsCaught: 2,
		}),
		week("2026-11-30T00:00:00Z"),
	];

	const section = sectionOf(pageOf(emptyAnswer({ weeks })), "Trends");

	assert.deepEqual(rowsOf(afterMarker(section, subHeadOf("Each week"))), [
		["2026-11-23", "1,234", "$0.50", "1 min", "2 min", "1", "2"],
		["2026-11-30", "0", "$0.00", "0 s", "0 s", "0", "0"],
	]);
});

test("thirty weeks have thirty places in each chart, in a box that scrolls on its own", () => {
	const weeks = Array.from({ length: 30 }, (_, index) =>
		week(
			Temporal.Instant.from("2026-01-05T00:00:00Z")
				.add({ hours: index * 168 })
				.toString(),
			{ inputTokens: index + 1 },
		),
	);

	const page = pageOf(emptyAnswer({ weeks }));

	assert.equal(datesOf(chartOf(page, "Tokens")).length, 30);
});

test("the three charts stand side by side as cards, each with its label at the top and its chart after it", () => {
	const section = sectionOf(
		pageOf(emptyAnswer({ weeks: [week("2026-11-16T00:00:00Z", SOMETHING)] })),
		"Trends",
	);

	const grid = captured(
		/<div class="chart-grid">([\s\S]*?<\/section>)<\/div>/,
		section,
	);

	assert.deepEqual(
		[
			...grid.matchAll(
				/<section class="chart chart-card">\n<div class="sub-head">([^<]*)<\/div>[\s\S]*?<div class="chart-scroll">/g,
			),
		].map(([, label]) => label),
		["Tokens", "Time", "Defects and faults"],
	);
	assert.ok(
		section.indexOf(subHeadOf("Each week")) >
			section.indexOf("</section></div>"),
	);
});
