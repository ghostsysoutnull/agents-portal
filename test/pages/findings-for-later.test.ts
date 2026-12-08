import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { FindingsSection } from "../../src/pages/findings-section.ts";
import { HistorySection } from "../../src/pages/history-section.ts";
import type {
	FindingAnswer,
	HistoryEvent,
} from "../../src/pages/item-answer.ts";
import { itemFigures } from "../../src/pages/item-figures.ts";
import { NO_PATH_LINKS } from "../../src/pages/path-links.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import type { FinderRowAnswer } from "../../src/pages/totals-answer.ts";
import { itemAnswer, noon, sessionOne } from "./item-answers.ts";
import { emptyAnswer, pageOf, rowsOf, sectionOf } from "./quality-portals.ts";

function finding(fields: Partial<FindingAnswer>): FindingAnswer {
	return {
		number: 1,
		at: noon,
		actor: sessionOne,
		foundBy: "reviewer",
		text: "A remark.",
		...fields,
	};
}

const FOR_LATER = { forLater: "AP-33" };

function findingsOf(findings: readonly FindingAnswer[]): string {
	const section = new FindingsSection(
		new TimeText("UTC", noon),
		"AP",
		NO_PATH_LINKS,
	);
	return section.render(findings, { usage: [], workingMs: 0 }).toString();
}

// The tally with each mark written as its word.
function tallyOf(findings: readonly FindingAnswer[]): string {
	const tally = /<p class="tally">(.*)<\/p>/.exec(findingsOf(findings))?.[1];
	return (tally ?? "").replace(/<span class="[^"]*">([^<]*)<\/span>/g, "$1");
}

// Item page, Findings

test("a finding for later reads for later and links the work item it concerns, in its cell of counts against", () => {
	const section = findingsOf([finding(FOR_LATER)]);

	assert.match(
		section,
		/<td><span class="muted">for later:<\/span> <a href="\/projects\/AP\/items\/AP-33">AP-33<\/a><\/td>/,
	);
});

test("the tally has for later after rejected, as muted words with no mark", () => {
	const tally = tallyOf([
		finding({ countsAgainst: "main" }),
		finding({ rejected: true }),
		finding(FOR_LATER),
		finding(FOR_LATER),
	]);

	assert.equal(
		tally,
		"Counts against: main 1, rejected 1, for later 2. Found by: reviewer 4.",
	);
});

test("the words rejected and for later of the tally are muted, with no mark", () => {
	const section = findingsOf([finding({ rejected: true }), finding(FOR_LATER)]);

	assert.match(
		section,
		/<span class="muted">rejected<\/span> 1, <span class="muted">for later<\/span> 1\./,
	);
});

test("the tally with findings for later only reads for later alone", () => {
	const tally = tallyOf([finding(FOR_LATER), finding(FOR_LATER)]);

	assert.equal(tally, "Counts against: for later 2. Found by: reviewer 2.");
});

test("the tally counts rejected for the rejected findings only", () => {
	const tally = tallyOf([finding({ rejected: true }), finding(FOR_LATER)]);

	assert.match(tally, /^Counts against: rejected 1, for later 1\./);
});

test("the figure faults found does not count a finding for later", () => {
	const figures = itemFigures(
		itemAnswer({
			claims: [{ session: 1, beganAt: noon }],
			findings: [finding({ countsAgainst: "main" }), finding(FOR_LATER)],
		}),
	).toString();

	assert.match(
		figures,
		/<span class="red">1<\/span><\/span> <span class="muted">fault found</,
	);
});

// Item page, History

function recorded(details: object): HistoryEvent {
	return {
		at: noon,
		actor: sessionOne,
		kind: "finding-recorded",
		details: { item: "AP-1", ...details },
	};
}

function historyWords(history: HistoryEvent[]): string[] {
	const section = new HistorySection(new TimeText("UTC", noon), "AP", "AP-1");
	return [
		...section
			.render(history)
			.toString()
			.matchAll(/<tr><td class="time">.*<\/tr>/g),
	].map(([row]) =>
		(row ?? "")
			.replace(/<[^>]*>/g, " ")
			.replace(/\s+/g, " ")
			.trim(),
	);
}

test("the history says recorded a finding for a finding for later, and its rejection is a second line", () => {
	const words = historyWords([
		recorded(FOR_LATER),
		{
			at: noon,
			actor: sessionOne,
			kind: "finding-rejected",
			details: { item: "AP-1" },
		},
	]);

	assert.deepEqual(
		words.map((row) => row.replace(/^\S+ session 1 /, "")),
		["recorded a finding", "rejected a finding"],
	);
});

test("two findings for later in a row are folded into one line", () => {
	const words = historyWords([recorded(FOR_LATER), recorded(FOR_LATER)]);

	assert.equal(words.length, 1);
});

// The feed

function saidOf(entry: FeedEntry): string | undefined {
	const feed = new FeedSection(new TimeText("UTC", noon), "AP").render([entry]);
	return /<div class="said">.*<\/div>/.exec(feed.toString())?.[0];
}

test("the feed says who found a finding for later and for which work item, as text", () => {
	const said = saidOf({
		at: noon,
		what: "finding-recorded",
		item: "AP-1",
		itemTitle: "The first task",
		text: "The Slice page will need the epic's title.",
		foundBy: "reviewer",
		forLater: "AP-33",
	});

	assert.equal(
		said,
		'<div class="said"><span class="muted">found by reviewer, for AP-33:</span> The Slice page will need the epic&#39;s title.</div>',
	);
});

// Quality page, Finders

function finders(more: Partial<FinderRowAnswer>): FinderRowAnswer {
	return {
		foundBy: "reviewer",
		faultsFound: 3,
		findingsRejected: 1,
		findingsForLater: 0,
		mixedFindings: 0,
		...more,
	};
}

function finderRows(rows: FinderRowAnswer[]): string[][] {
	const page = pageOf(emptyAnswer({ finders: rows }));
	return rowsOf(sectionOf(page, "Finders"));
}

test("the Finders table has the column For later after Findings rejected", () => {
	const page = pageOf(emptyAnswer({ finders: [finders({})] }));

	const headings = [
		...sectionOf(page, "Finders").matchAll(/<th[^>]*>([^<]*)<\/th>/g),
	].map(([, name]) => name);

	assert.deepEqual(headings, [
		"Found by",
		"Model and effort",
		"Faults caught",
		"Findings rejected",
		"For later",
		"Share rejected",
	]);
});

test("the share rejected counts a finding for later as a finding that was right", () => {
	const rows = finderRows([
		finders({ faultsFound: 1, findingsRejected: 1, findingsForLater: 2 }),
	]);

	assert.deepEqual(rows, [["reviewer", "no data", "1", "1", "2", "25%"]]);
});

test("a finder with findings for later only has a share rejected of 0%", () => {
	const rows = finderRows([
		finders({ faultsFound: 0, findingsRejected: 0, findingsForLater: 3 }),
	]);

	assert.deepEqual(rows, [["reviewer", "no data", "0", "0", "3", "0%"]]);
});
