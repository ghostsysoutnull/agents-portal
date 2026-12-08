import assert from "node:assert/strict";
import { test } from "node:test";
import type { FeedEntry } from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { portalWithTwoSessions } from "../api/portal.ts";
import {
	makeKind,
	setSuggestionState,
	startRetrospective,
	suggest,
} from "./quality-portals.ts";
import { bodyRowsOf } from "./table-rows.ts";

// The feed's lines for a suggestion made and its state set. The rules are in
// docs/design/retrospective.md, "The Quality page and the feed, second part
// (AP-142)".

const at = "2026-12-04T12:00:00Z";
const COMMIT = "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b";

const made: FeedEntry = {
	at,
	session: 3,
	what: "suggestion-made",
	suggestion: 7,
	text: "The brief says what a missing field gets.\nMore.",
};

const putIntoEffect: FeedEntry = {
	at,
	session: 3,
	what: "suggestion-state-set",
	suggestion: 7,
	state: "in-effect",
	commit: COMMIT,
};

function judged(state: "helped" | "withdrawn", why: string): FeedEntry {
	return {
		at,
		session: 3,
		what: "suggestion-state-set",
		suggestion: 7,
		state,
		why,
	};
}

function render(feed: readonly FeedEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The cell of what happened, with its mark, its sentence and its second line,
// as text.
function whatHappenedOf(entry: FeedEntry): string {
	const [cells] = bodyRowsOf(render([entry]));
	return cells?.at(-1) ?? "";
}

// The second line of the entry's row, or undefined when it has none.
function saidOf(entry: FeedEntry): string | undefined {
	return /<div class="said">.*<\/div>/.exec(render([entry]))?.[0];
}

// The sentences

test('a suggestion made reads "made suggestion 7", after the mark change', () => {
	assert.equal(
		whatHappenedOf({ ...made, text: "" }),
		"change made suggestion 7",
	);
});

test('a suggestion put into effect reads "put suggestion 7 into effect with commit" and the short id, as text', () => {
	assert.equal(
		whatHappenedOf(putIntoEffect),
		"change put suggestion 7 into effect with commit 1a2b3c4",
	);
	assert.match(
		render([putIntoEffect]),
		/<td><span class="mark grey">change<\/span> put suggestion 7 into effect with commit 1a2b3c4<\/td>/,
	);
});

test('a suggestion judged helped reads "judged suggestion 7 as helped"', () => {
	assert.equal(
		whatHappenedOf(judged("helped", "")),
		"change judged suggestion 7 as helped",
	);
});

test('a suggestion withdrawn reads "withdrew suggestion 7"', () => {
	assert.equal(
		whatHappenedOf(judged("withdrawn", "")),
		"change withdrew suggestion 7",
	);
});

test("a suggestion's line has the mark change, grey, names no work item and has no link", () => {
	const feed = render([made, putIntoEffect, judged("helped", "It helped.")]);

	assert.equal([...feed.matchAll(/<span class="mark grey">change/g)].length, 3);
	assert.doesNotMatch(
		feed.replace(/<a href="\/projects\/AP\/sessions\/\d+">[^<]*<\/a>/g, ""),
		/<a /,
	);
});

test("a suggestion's number of a thousand or more has no thousands separated", () => {
	assert.equal(
		whatHappenedOf({ ...putIntoEffect, suggestion: 1204 }),
		"change put suggestion 1204 into effect with commit 1a2b3c4",
	);
});

// The second lines

test("a suggestion made has the excerpt of its text under its sentence", () => {
	assert.equal(
		saidOf(made),
		'<div class="said">The brief says what a missing field gets.</div>',
	);
});

for (const [state, sentence] of [
	["helped", "judged suggestion 7 as helped"],
	["withdrawn", "withdrew suggestion 7"],
] as const) {
	test(`a suggestion ${state} has "why:" muted and the excerpt of why not muted under its sentence`, () => {
		const feed = render([judged(state, "\nThe faults went down.\nMore.")]);

		assert.match(
			feed,
			new RegExp(
				`${sentence}<div class="said"><span class="muted">why:</span> The faults went down\\.</div></td>`,
			),
		);
	});
}

test("a suggestion put into effect has no second line", () => {
	assert.equal(saidOf(putIntoEffect), undefined);
});

test("a why or a text with no excerpt gives no second line", () => {
	assert.equal(saidOf(judged("helped", "  \n ")), undefined);
	assert.equal(saidOf({ ...made, text: " " }), undefined);
});

// From a real record

test("a suggestion made and put into effect are lines of the Activity page", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal, 2);
	await makeKind(portal, "a rule with a gap", 2);
	await suggest(portal, "The brief says what a missing field gets.", {
		session: 2,
	});
	await setSuggestionState(portal, 1, {
		state: "in-effect",
		commit: COMMIT,
		session: 2,
	});

	const { text } = await portal.getPage("/projects/AP/activity");

	assert.match(
		text,
		/<span class="mark grey">change<\/span> put suggestion 1 into effect with commit 1a2b3c4<\/td>/,
	);
	assert.match(
		text,
		/<span class="mark grey">change<\/span> made suggestion 1<div class="said">The brief says what a missing field gets\.<\/div><\/td>/,
	);
});
