import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	PeriodRetrospectiveAnswer,
	RetrospectivePeriodAnswer,
} from "../../src/pages/retrospective-periods-answer.ts";
import { portalWithTwoSessions } from "../api/portal.ts";
import {
	captured,
	headsOf,
	pageOfPeriods,
	partsOf,
	qualityPage,
	rowsOf,
	sectionOf,
	subHeadOf,
	textOf,
} from "./quality-portals.ts";

// The table "Work after each retrospective" of the Quality page. The rules are
// in docs/design/retrospective.md, "The work after each retrospective: the
// address and the table (AP-251)". Most answers are written by hand.

const SECTION = "Retrospectives";
const HEADING = "Work after each retrospective";
const PERIOD_LINE =
	"Each row holds the work items finished after that retrospective started and before the next one did, with their figures as they are now.";
const NO_SUGGESTIONS = { made: 0, inEffect: 0, helped: 0, withdrawn: 0 };
const MINUTE = 60_000;

function period(
	overrides: Partial<RetrospectivePeriodAnswer> = {},
): RetrospectivePeriodAnswer {
	return {
		workItems: 4,
		withUsage: 4,
		costUsd: 10,
		workingMs: 8 * MINUTE,
		faultsCaught: 6,
		faultsByHuman: 1,
		defectsCaused: 2,
		...overrides,
	};
}

function retrospective(
	number: number,
	overrides: Partial<PeriodRetrospectiveAnswer> = {},
): PeriodRetrospectiveAnswer {
	return {
		number,
		item: `AP-${number + 100}`,
		suggestions: NO_SUGGESTIONS,
		...overrides,
	};
}

// The work before retrospective 1, and after it.
function afterOne(
	overrides: Partial<RetrospectivePeriodAnswer> = {},
): RetrospectivePeriodAnswer[] {
	return [period(), period({ retrospective: retrospective(1), ...overrides })];
}

// The part from its heading to the heading "Suggestions".
function partOf(page: string): string {
	const { from } = partsOf(sectionOf(page, SECTION), HEADING);
	return partsOf(from, "Suggestions").before;
}

function rowsOfPeriods(periods: readonly RetrospectivePeriodAnswer[]) {
	return rowsOf(partOf(pageOfPeriods(periods)));
}

// The second row's cells, of the work after retrospective 1.
function cellsAfterOne(overrides: Partial<RetrospectivePeriodAnswer>) {
	return rowsOfPeriods(afterOne(overrides))[1];
}

// The value of each cell of each row a click on a head orders by, absent when
// the cell has none.
function sortValuesOf(part: string): (string | undefined)[][] {
	const body = captured(/<tbody>([\s\S]*)<\/tbody>/, part);
	return body
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			[...row.matchAll(/<td([^>]*)>/g)].map(
				([, attributes]) => /data-sort="([^"]*)"/.exec(attributes ?? "")?.[1],
			),
		);
}

// Where it is, and when it is not there

test("with no period nothing of it is there: no heading, no line and no table", () => {
	const section = sectionOf(pageOfPeriods([]), SECTION);

	assert.equal(section.includes(subHeadOf(HEADING)), false);
	assert.equal(section.includes(PERIOD_LINE), false);
	assert.equal(section.match(/<table/g)?.length ?? 0, 0);
});

test("it stands after the table of retrospectives and before the suggestions", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/retrospectives", { session: 1 });

	const section = sectionOf(await qualityPage(portal), SECTION);

	const retrospectivesTable = section.indexOf("<table");
	const heading = section.indexOf(subHeadOf(HEADING));
	const suggestions = section.indexOf(subHeadOf("Suggestions"));
	assert.ok(retrospectivesTable !== -1 && retrospectivesTable < heading);
	assert.ok(heading < suggestions);
});

test("the page shows the rows of the address", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 2 });
	await portal.post("/projects/AP/retrospectives", { session: 1 });

	const rows = rowsOf(partOf(await qualityPage(portal)));

	assert.deepEqual(rows, [
		[
			"before retrospective 1",
			"1",
			"no data",
			"no data",
			"0.0",
			"0.0",
			"0",
			"",
			"",
		],
		[
			"after retrospective 1 | so far",
			"0",
			"no work item",
			"no work item",
			"no work item",
			"no work item",
			"0",
			"no data",
			"none",
		],
	]);
});

test("its heading is one level below the section's, with the muted line under it", () => {
	const part = partOf(pageOfPeriods(afterOne()));

	assert.ok(part.startsWith(subHeadOf(HEADING)));
	assert.ok(part.includes(`<p class="muted">${PERIOD_LINE}</p>`));
});

// The heads

test("the heads are in order, the figures standing right, and each may wrap", () => {
	const part = partOf(pageOfPeriods(afterOne()));

	assert.deepEqual(
		headsOf(part).map(({ text, standsRight }) => [text, standsRight]),
		[
			["Work finished", false],
			["Work items", true],
			["Money for each (estimate)", true],
			["Working time for each", true],
			["Faults caught for each", true],
			["Faults the human found for each", true],
			["Defects caused", true],
			["The retrospective's own cost (estimate)", true],
			["Its suggestions", false],
		],
	);
	assert.equal(part.match(/<th[^>]*white-space:normal/g)?.length, 9);
});

// Work finished

test("the first row is the work before retrospective 1, and its last two cells are empty", () => {
	const [first] = rowsOfPeriods(afterOne());

	assert.equal(first?.[0], "before retrospective 1");
	assert.deepEqual(first?.slice(7), ["", ""]);
});

test("a retrospective's row links its number to its page", () => {
	const part = partOf(
		pageOfPeriods([period(), period({ retrospective: retrospective(3) })]),
	);

	assert.ok(
		part.includes(
			'after retrospective <a href="/projects/AP/retrospectives/3">3</a>',
		),
	);
});

test("the last row says so far, and the rows before it do not", () => {
	const rows = rowsOfPeriods([
		period(),
		period({ retrospective: retrospective(1) }),
		period({ retrospective: retrospective(2) }),
	]);

	assert.deepEqual(
		rows.map((row) => row[0]),
		[
			"before retrospective 1",
			"after retrospective 1",
			"after retrospective 2 | so far",
		],
	);
});

test("a first row that is the only one does not say so far", () => {
	const [only] = rowsOfPeriods([period()]);

	assert.equal(only?.[0], "before retrospective 1");
});

test("the cell of Work finished does not wrap", () => {
	const part = partOf(pageOfPeriods(afterOne()));

	assert.equal(part.match(/<td style="white-space:nowrap"/g)?.length, 2);
});

test("a retrospective's number of a thousand or more has no thousands separated", () => {
	const rows = rowsOfPeriods([
		period(),
		period({ retrospective: retrospective(1000) }),
	]);

	assert.equal(rows[1]?.[0], "after retrospective 1000 | so far");
});

// The figures for each work item

test("the money and the working time are divided by the work items with usage", () => {
	const cells = cellsAfterOne({
		workItems: 3,
		withUsage: 3,
		costUsd: 1,
		workingMs: 9 * MINUTE,
	});

	assert.deepEqual(cells?.slice(1, 4), ["3", "$0.33", "3 min"]);
});

test("with usage on some work items and not on others, a muted line says on how many", () => {
	const cells = cellsAfterOne({
		workItems: 108,
		withUsage: 93,
		costUsd: 93 * 6,
		workingMs: 93 * 15 * MINUTE,
	});

	assert.deepEqual(cells?.slice(2, 4), [
		"$6.00 | on 93 with data",
		"15 min | on 93 with data",
	]);
});

test("with usage on no work item of the row, the money and the time read no data", () => {
	const cells = cellsAfterOne({ withUsage: 0, costUsd: 0, workingMs: 0 });

	assert.deepEqual(cells?.slice(2, 4), ["no data", "no data"]);
});

test("the faults for each work item have one figure after the point", () => {
	const cells = cellsAfterOne({
		workItems: 7,
		faultsCaught: 60,
		faultsByHuman: 1,
	});

	assert.deepEqual(cells?.slice(4, 6), ["8.6", "0.1"]);
});

test("a half rounds up, and no fault reads 0.0", () => {
	const cells = cellsAfterOne({
		workItems: 4,
		faultsCaught: 1,
		faultsByHuman: 0,
	});

	assert.deepEqual(cells?.slice(4, 6), ["0.3", "0.0"]);
});

test("a row with no work item reads 0, no work item in the four cells for each, and 0 defects caused", () => {
	const cells = cellsAfterOne({
		workItems: 0,
		withUsage: 0,
		costUsd: 0,
		workingMs: 0,
		faultsCaught: 0,
		faultsByHuman: 0,
		defectsCaused: 0,
	});

	assert.deepEqual(cells?.slice(1, 7), [
		"0",
		"no work item",
		"no work item",
		"no work item",
		"no work item",
		"0",
	]);
});

test("counts of a thousand or more have their thousands separated", () => {
	const cells = cellsAfterOne({
		workItems: 2500,
		withUsage: 1234,
		costUsd: 1234,
		workingMs: 1234 * MINUTE,
		defectsCaused: 1001,
	});

	assert.deepEqual(
		[cells?.[1], cells?.[2], cells?.[6]],
		["2,500", "$1.00 | on 1,234 with data", "1,001"],
	);
});

// The retrospective's own cost

test("the retrospective's own cost has its money and, under it, its working time", () => {
	const cells = cellsAfterOne({
		retrospective: retrospective(1, { costUsd: 2.24, workingMs: 6 * MINUTE }),
	});

	assert.equal(cells?.[7], "$2.24 | 6 min working");
});

test("a retrospective whose work item has no usage reads no data for its own cost", () => {
	assert.equal(cellsAfterOne({})?.[7], "no data");
});

// Its suggestions

function suggestionsCellOf(
	suggestions: PeriodRetrospectiveAnswer["suggestions"],
): string | undefined {
	return cellsAfterOne({
		retrospective: retrospective(1, { suggestions }),
	})?.[8];
}

test("a retrospective that made no suggestion reads none", () => {
	assert.equal(suggestionsCellOf(NO_SUGGESTIONS), "none");
});

test("each state alone is written in its words", () => {
	assert.deepEqual(
		[
			{ ...NO_SUGGESTIONS, made: 1 },
			{ ...NO_SUGGESTIONS, inEffect: 1 },
			{ ...NO_SUGGESTIONS, helped: 3 },
			{ ...NO_SUGGESTIONS, withdrawn: 2 },
		].map(suggestionsCellOf),
		["1 made", "1 in effect", "3 helped", "2 withdrawn"],
	);
});

test("several states are joined in the order made, in effect, helped, withdrawn", () => {
	assert.equal(
		suggestionsCellOf({ made: 2, inEffect: 1, helped: 1, withdrawn: 2 }),
		"2 made, 1 in effect, 1 helped, 2 withdrawn",
	);
	assert.equal(
		suggestionsCellOf({ ...NO_SUGGESTIONS, made: 2, inEffect: 1 }),
		"2 made, 1 in effect",
	);
});

test("a count of suggestions of a thousand or more has its thousands separated", () => {
	assert.equal(
		suggestionsCellOf({ ...NO_SUGGESTIONS, withdrawn: 1000 }),
		"1,000 withdrawn",
	);
});

// What a click orders by

test("each cell orders by the number it shows, not rounded", () => {
	const part = partOf(
		pageOfPeriods([
			period(),
			period({
				retrospective: retrospective(3, {
					costUsd: 2.5,
					workingMs: MINUTE,
					suggestions: { made: 1, inEffect: 2, helped: 0, withdrawn: 3 },
				}),
				workItems: 3,
				withUsage: 2,
				costUsd: 1,
				workingMs: 5,
				faultsCaught: 1,
				faultsByHuman: 2,
				defectsCaused: 4,
			}),
		]),
	);

	assert.deepEqual(sortValuesOf(part)[1], [
		"3",
		"3",
		"0.5",
		"2.5",
		`${1 / 3}`,
		`${2 / 3}`,
		"4",
		"2.5",
		"6",
	]);
});

test("the first row orders as 0 in Work finished, and its empty cells have no value", () => {
	const part = partOf(pageOfPeriods(afterOne()));

	const [first] = sortValuesOf(part);

	assert.equal(first?.[0], "0");
	assert.deepEqual(first?.slice(7), [undefined, undefined]);
});

test("a cell that reads no data or no work item has no value", () => {
	const noData = partOf(
		pageOfPeriods(afterOne({ withUsage: 0, costUsd: 0, workingMs: 0 })),
	);
	const noWorkItem = partOf(
		pageOfPeriods(
			afterOne({
				workItems: 0,
				withUsage: 0,
				costUsd: 0,
				workingMs: 0,
				faultsCaught: 0,
				faultsByHuman: 0,
			}),
		),
	);

	assert.deepEqual(sortValuesOf(noData)[1]?.slice(2, 4), [
		undefined,
		undefined,
	]);
	assert.deepEqual(sortValuesOf(noData)[1]?.[7], undefined);
	assert.deepEqual(sortValuesOf(noWorkItem)[1]?.slice(2, 6), [
		undefined,
		undefined,
		undefined,
		undefined,
	]);
});

test("the page judges nothing: no mark and no row of sums", () => {
	const part = partOf(pageOfPeriods(afterOne()));

	assert.equal(part.includes('class="mark'), false);
	assert.equal(part.includes("data-bottom"), false);
	assert.equal(textOf(part).includes("Total"), false);
});
