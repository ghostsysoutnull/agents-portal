import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { portalWithTwoSessions } from "../api/portal.ts";

const at = "2026-12-04T12:00:00Z";

const named = { item: "AP-7", itemTitle: "Commits recorded" };

function feedOf(entry: FeedEntry): string {
	return new FeedSection(new TimeText("UTC", at), "AP")
		.render([entry])
		.toString();
}

// The second line of the entry's row, or undefined when it has none.
function saidOf(entry: FeedEntry): string | undefined {
	return /<div class="said">.*<\/div>/.exec(feedOf(entry))?.[0];
}

test("a note's row has the excerpt of its text under its sentence", () => {
	const feed = feedOf({
		at,
		what: "note-added",
		...named,
		text: "The first line.\nMore.",
	});

	assert.match(
		feed,
		/added a note to <a href="\/projects\/AP\/items\/AP-7">AP-7<\/a> <span class="muted">\(Commits recorded\)<\/span><div class="said">The first line\.<\/div><\/td>/,
	);
});

test("a fault's row says who found it and whose work it was in, muted, before its excerpt", () => {
	const said = saidOf({
		at,
		what: "finding-recorded",
		...named,
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "main",
	});

	assert.equal(
		said,
		'<div class="said"><span class="muted">found by reviewer, counts against main:</span> A held claim is not refused.</div>',
	);
});

test("a rejected finding's row says who found it, before its excerpt", () => {
	const said = saidOf({
		at,
		what: "finding-rejected",
		...named,
		text: "Not real.",
		foundBy: "tester",
	});

	assert.equal(
		said,
		'<div class="said"><span class="muted">found by tester:</span> Not real.</div>',
	);
});

test("a withdrawn finding's row says who found it, before its excerpt", () => {
	const said = saidOf({
		at,
		what: "finding-withdrawn",
		...named,
		text: "A held claim is not refused.",
		foundBy: "reviewer",
	});

	assert.equal(
		said,
		'<div class="said"><span class="muted">found by reviewer:</span> A held claim is not refused.</div>',
	);
});

test("a handoff's row has the excerpt of what it says was done", () => {
	const said = saidOf({
		at,
		session: 1,
		what: "session-handed-off",
		done: "- One thing is done.\n- Another.",
	});

	assert.equal(said, '<div class="said">One thing is done.</div>');
});

const SENTENCE_ALONE: ReadonlyArray<readonly [string, FeedEntry]> = [
	[
		"a note of whitespace alone",
		{ at, what: "note-added", ...named, text: " \n " },
	],
	["a note's entry with no text", { at, what: "note-added", ...named }],
	[
		"a fault's entry with no countsAgainst",
		{
			at,
			what: "finding-recorded",
			...named,
			text: "A held claim is not refused.",
			foundBy: "reviewer",
		},
	],
	[
		"a finding of whitespace alone",
		{
			at,
			what: "finding-rejected",
			...named,
			text: "  ",
			foundBy: "reviewer",
		},
	],
	[
		"a handoff's entry with no done",
		{ at, session: 1, what: "session-handed-off" },
	],
	[
		"a handoff whose done is empty",
		{ at, session: 1, what: "session-handed-off", done: "" },
	],
];

for (const [name, entry] of SENTENCE_ALONE) {
	test(`the row of ${name} has its sentence alone`, () => {
		const feed = feedOf(entry);

		assert.doesNotMatch(feed, /class="said"|found by/);
	});
}

test("a text with < in it is escaped in the second line", () => {
	const said = saidOf({
		at,
		what: "note-added",
		...named,
		text: "<script> & co",
	});

	assert.equal(said, '<div class="said">&lt;script&gt; &amp; co</div>');
});

test("a row with a second line has one mark", () => {
	const feed = feedOf({
		at,
		what: "finding-recorded",
		...named,
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "main",
	});

	assert.equal(feed.match(/class="mark /g)?.length, 1);
});

test("a work item's history with a note and a finding has no second line", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "A remark." });
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});

	const { text } = await portal.getPage("/projects/AP/items/AP-1");

	const history = text.slice(text.indexOf("<h2>History</h2>"));
	assert.match(history, /added a note/);
	assert.doesNotMatch(history, /class="said"|A remark\.|A held claim/);
});
