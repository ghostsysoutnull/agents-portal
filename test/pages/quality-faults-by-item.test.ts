import assert from "node:assert/strict";
import { test } from "node:test";
import type { FaultsByItemRowAnswer } from "../../src/pages/totals-answer.ts";
import type { Portal } from "../api/portal.ts";
import {
	emptyAnswer,
	figuresOf,
	headsOf,
	pageOf,
	portalWithSessionHoldingAP1,
	qualityPage,
	rowsOf,
	sectionOf,
} from "./quality-portals.ts";

const HEADING = "Faults by work item";
const DAYS = 24 * 60;
const FINDING = "/projects/AP/items/AP-1/finding";

// The project of portalWithSessionHoldingAP1, where AP-1 has a fault against
// the developer, one against main and a rejected finding, and is marked done
// at minute 10; and AP-2 is claimed at minute 12 and has a fault against the
// developer.
async function portalWithFaults(): Promise<Portal> {
	const portal = await portalWithSessionHoldingAP1();
	await portal.post(FINDING, {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post(FINDING, {
		foundBy: "reviewer",
		countsAgainst: "main",
		text: "A title is too long.",
	});
	await portal.post(FINDING, {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});
	portal.atMinute(10);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	portal.atMinute(12);
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A claim is lost.",
	});
	return portal;
}

function itemRow(
	more: Partial<FaultsByItemRowAnswer> = {},
): FaultsByItemRowAnswer {
	return {
		id: "AP-1",
		title: "The first task",
		status: "done",
		doneAt: "2026-12-04T11:00:00Z",
		faults: [{ name: "developer", count: 1 }],
		findingsRejected: 0,
		findingsBefore: 0,
		...more,
	};
}

function sectionOfRows(items: readonly FaultsByItemRowAnswer[]): string {
	return sectionOf(pageOf(emptyAnswer({ faultsByItem: items })), HEADING);
}

function rowsOfItems(items: readonly FaultsByItemRowAnswer[]): string[][] {
	return rowsOf(sectionOfRows(items));
}

test("a done work item and a started one have a row each, with each column", async () => {
	const portal = await portalWithFaults();

	const rows = rowsOf(sectionOf(await qualityPage(portal), HEADING));

	assert.deepEqual(rows.slice(0, 2), [
		["AP-1", "The first task", "12:10:00", "1", "1", "1"],
		["AP-2", "The second task", "◐started", "0", "1", "0"],
	]);
});

test("the id of a row is linked to its Item page", async () => {
	const portal = await portalWithFaults();

	const section = sectionOf(await qualityPage(portal), HEADING);

	assert.ok(section.includes('<a href="/projects/AP/items/AP-1">AP-1</a>'));
});

test("the heads of the names are marks, and the other heads are words", async () => {
	const portal = await portalWithFaults();

	const heads = headsOf(sectionOf(await qualityPage(portal), HEADING));

	assert.deepEqual(
		heads.map(({ text, markColour }) => ({ text, markColour })),
		[
			{ text: "Id", markColour: undefined },
			{ text: "Title", markColour: undefined },
			{ text: "Done", markColour: undefined },
			{ text: "main", markColour: "violet" },
			{ text: "developer", markColour: "blue" },
			{ text: "Findings rejected", markColour: undefined },
		],
	);
});

test("the heads of the columns of figures stand right, and the others do not", async () => {
	const portal = await portalWithFaults();

	const heads = headsOf(sectionOf(await qualityPage(portal), HEADING));

	assert.deepEqual(
		heads.map(({ standsRight }) => standsRight),
		[false, false, false, true, true, true],
	);
});

test("a started work item has its status as a pill in Done", async () => {
	const portal = await portalWithFaults();

	const section = sectionOf(await qualityPage(portal), HEADING);

	assert.ok(
		section.includes(
			`<td class="status-cell" data-sort="${Number.MAX_SAFE_INTEGER}"><span class="status-pill s-started"><span class="sym">◐</span>started</span></td>`,
		),
	);
});

test("the last row has the sums of the rows above it", async () => {
	const portal = await portalWithFaults();

	const rows = rowsOf(sectionOf(await qualityPage(portal), HEADING));

	assert.deepEqual(rows[2], ["All", "2 work items", "", "1", "2", "1"]);
});

test("the sums of the columns of names are the faults caught of the head of the page", async () => {
	const portal = await portalWithFaults();
	const page = await qualityPage(portal);

	const sums = rowsOf(sectionOf(page, HEADING)).at(-1)?.slice(3, -1) ?? [];
	const headFigure = figuresOf(page).find(
		([, words]) => words === "faults caught",
	);

	assert.deepEqual(
		[sums.reduce((total, sum) => total + Number(sum), 0).toString()],
		[headFigure?.[0]],
	);
});

test("a period leaves out a work item whose findings are all from before it", async () => {
	const portal = await portalWithFaults();
	portal.atMinute(8 * DAYS);
	await portal.post("/projects/AP/items/AP-2/finding", {
		foundBy: "reviewer",
		countsAgainst: "main",
		text: "A late fault.",
	});

	const rows = rowsOf(sectionOf(await qualityPage(portal, "?days=7"), HEADING));

	assert.deepEqual(rows, [
		[
			"AP-2",
			"The second task | 1 more finding before this period",
			"◐started",
			"1",
			"0",
		],
		["All", "1 work item", "", "1", "0"],
	]);
});

test("a project with no row has the line for none", () => {
	const section = sectionOfRows([]);

	assert.ok(
		section.includes(
			'<p class="muted">No fault was caught and no finding was rejected in this period.</p>',
		),
	);
	assert.ok(!section.includes("<table>"));
});

test("one row alone has a last row of one work item", () => {
	const rows = rowsOfItems([itemRow()]);

	assert.deepEqual(rows, [
		["AP-1", "The first task", "11:00:00", "0", "1", "0"],
		["All", "1 work item", "", "0", "1", "0"],
	]);
});

test("rows with only rejected findings have main as the one column of a name, reading 0", () => {
	const items = [itemRow({ faults: [], findingsRejected: 2 })];

	const section = sectionOfRows(items);

	assert.deepEqual(
		headsOf(section).map(({ text }) => text),
		["Id", "Title", "Done", "main", "Findings rejected"],
	);
	assert.deepEqual(rowsOf(section)[0], [
		"AP-1",
		"The first task",
		"11:00:00",
		"0",
		"2",
	]);
});

test("the columns of names are main and then the others, as text is ordered, each with its own count", () => {
	const items = [
		itemRow({
			faults: [
				{ name: "human", count: 4 },
				{ name: "developer", count: 3 },
				{ name: "main", count: 5 },
			],
		}),
		itemRow({
			id: "AP-2",
			faults: [
				{ name: "Reviewer", count: 2 },
				{ name: "Main", count: 1 },
			],
		}),
	];

	const section = sectionOfRows(items);

	assert.deepEqual(
		headsOf(section)
			.map(({ text }) => text)
			.slice(3, -1),
		["main", "Main", "Reviewer", "developer", "human"],
	);
	assert.deepEqual(
		rowsOf(section).map((row) => row.slice(3)),
		[
			["5", "0", "0", "3", "4", "0"],
			["0", "1", "2", "0", "0", "0"],
			["5", "1", "2", "3", "4", "0"],
		],
	);
});

test("a row with findings before the period has a line under its title", () => {
	const items = [
		itemRow({ findingsBefore: 1 }),
		itemRow({ id: "AP-2", findingsBefore: 3 }),
		itemRow({ id: "AP-3", findingsBefore: 0 }),
	];

	const rows = rowsOfItems(items);

	assert.deepEqual(
		rows.slice(0, 3).map((row) => row[1]),
		[
			"The first task | 1 more finding before this period",
			"The first task | 3 more findings before this period",
			"The first task",
		],
	);
});

test("the last row has no line on findings before the period", () => {
	const rows = rowsOfItems([itemRow({ findingsBefore: 2 })]);

	assert.equal(rows[1]?.[1], "1 work item");
});

test("a row with no time of being done has its status as a pill in Done", () => {
	const items = [
		itemRow({ id: "AP-4", status: "open" }),
		itemRow({ id: "AP-5", status: "archived" }),
	].map(({ doneAt: _doneAt, ...row }) => row);

	const section = sectionOfRows(items);

	assert.deepEqual(
		rowsOf(section)
			.slice(0, 2)
			.map((row) => row[2]),
		["○open", "archived"],
	);
	assert.ok(section.includes('<span class="status-pill s-open">'));
	assert.ok(
		section.includes('<span class="status-pill s-open">archived</span>'),
	);
});

test("a count of a thousand or more has its thousands separated", () => {
	const items = [
		itemRow({ faults: [{ name: "developer", count: 1_204 }] }),
		itemRow({ id: "AP-2", faults: [], findingsRejected: 1_000 }),
	];

	const rows = rowsOfItems(items);

	assert.deepEqual(rows[2], ["All", "2 work items", "", "0", "1,204", "1,000"]);
});

test("the section stands after Finders and before Retrospectives", () => {
	const page = pageOf(emptyAnswer());

	const headings = [...page.matchAll(/<h2>([^<]*)<\/h2>/g)].map(
		([, heading]) => heading,
	);

	assert.deepEqual(headings.slice(-5, -2), [
		"Finders",
		HEADING,
		"Retrospectives",
	]);
});
