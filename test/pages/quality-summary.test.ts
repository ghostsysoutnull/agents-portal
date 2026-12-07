import assert from "node:assert/strict";
import { test } from "node:test";
import type { RetrospectiveAnswer } from "../../src/pages/retrospectives-answer.ts";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import {
	NO_RETROSPECTIVES,
	pageOfReading,
	partsOf,
	qualityPage,
	rowsOf,
	sectionOf,
	startRetrospective,
} from "./quality-portals.ts";

// The column Summary of the table of retrospectives: the excerpt of each done
// retrospective's closing note. The rules are in docs/design/retrospective.md,
// "The Quality page and the feed, second part (AP-142)". The portal of each
// test has AP's tasks AP-1 and AP-2 and its sessions 1 and 2, so that its
// first retrospective's work item is AP-3.

const HEADING = "Retrospectives";
const SUMMARY_COLUMN = 5;

async function summaryCellAt(portal: Portal): Promise<string | undefined> {
	const section = sectionOf(await qualityPage(portal), HEADING);
	return rowsOf(partsOf(section, "Suggestions").before)[0]?.[SUMMARY_COLUMN];
}

async function portalWithRetrospectiveDone(
	closingNote: string,
): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		closingNote,
	});
	return portal;
}

test("a done retrospective's summary cell is the first line of its closing note", async () => {
	const portal = await portalWithRetrospectiveDone(
		"Three kinds made and 12 findings sorted.\n\nDone:\n- Kind 1 made.",
	);

	assert.equal(
		await summaryCellAt(portal),
		"Three kinds made and 12 findings sorted.",
	);
});

test("a summary whose first lines are empty gives its first line that is not", async () => {
	const portal = await portalWithRetrospectiveDone(
		"\n   \n- The first line that is not empty.\nThe next.",
	);

	assert.equal(
		await summaryCellAt(portal),
		"The first line that is not empty.",
	);
});

test("a retrospective under way has an empty summary cell", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal);
	await portal.post("/projects/AP/items/AP-3/note", {
		text: "A note while under way.",
		session: 1,
	});

	assert.equal(await summaryCellAt(portal), "");
});

test("a closing note of whitespace alone gives an empty summary cell", async () => {
	const portal = await portalWithRetrospectiveDone("   ");

	assert.equal(await summaryCellAt(portal), "");
});

test("a long summary is cut as the feed cuts an excerpt", () => {
	const retrospective: RetrospectiveAnswer = {
		number: 1,
		item: "AP-3",
		session: 1,
		startedAt: "2026-12-04T12:00:00Z",
		status: "done",
		summary: `${"word ".repeat(40)}\nThe next line.`,
	};
	const page = pageOfReading({
		...NO_RETROSPECTIVES,
		retrospectives: [retrospective],
	});

	const section = sectionOf(page, HEADING);

	const cell = rowsOf(partsOf(section, "Suggestions").before)[0]?.[
		SUMMARY_COLUMN
	];
	assert.equal(cell, `${"word ".repeat(27)}word…`);
});

test("the summary is escaped", () => {
	const retrospective: RetrospectiveAnswer = {
		number: 1,
		item: "AP-3",
		session: 1,
		startedAt: "2026-12-04T12:00:00Z",
		status: "done",
		summary: "<b>Not bold</b> & plain.",
	};

	const page = pageOfReading({
		...NO_RETROSPECTIVES,
		retrospectives: [retrospective],
	});

	assert.match(
		sectionOf(page, HEADING),
		/<td class="wide" data-sort-word="&lt;b&gt;not bold&lt;\/b&gt; &amp; plain\.">&lt;b&gt;Not bold&lt;\/b&gt; &amp; plain\.<\/td>/,
	);
});
