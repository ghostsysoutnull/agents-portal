import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityEntry } from "../../src/pages/activity-answer.ts";
import type {
	TimelineQuestionAnswer,
	TimelineSessionAnswer,
} from "../../src/pages/timeline-answer.ts";
import {
	type Element,
	elementsOf,
	firstElementOf,
	laneOf,
	renderedTimeline,
	shareOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The window is 2 minutes long and ends at 12:00:00, so 11:59:00 stands at 50.
const IN_WINDOW = "2026-12-04T11:59:00Z";
const BEFORE_WINDOW = "2026-12-04T11:50:00Z";

function markupOf(changes: Partial<TimelineSessionAnswer>): string {
	return renderedTimeline(timelineOf([laneOf(changes)]));
}

function headOf(changes: Partial<TimelineSessionAnswer>): string {
	return (
		/<div class="tl-who">[\s\S]*?<\/div>/.exec(markupOf(changes))?.[0] ?? ""
	);
}

function handoffMarksOf(changes: Partial<TimelineSessionAnswer>): Element[] {
	return elementsOf(markupOf(changes), "tl-hoev");
}

function claimedAt(at: string): ActivityEntry {
	return { at, what: "item-claimed", item: "AP-118", itemTitle: "The title" };
}

const WAITING: TimelineQuestionAnswer = {
	number: 47,
	text: "Shall I go on?",
	askedAt: "2026-12-04T11:59:30Z",
	state: "open",
};

const HOLDS_NOTHING: Partial<TimelineSessionAnswer> = {
	item: undefined,
	heldSince: undefined,
};

// The lane's head

test("the head says 'Handing off started' after the name and before the work item held", () => {
	const head = headOf({ handoffStartedAt: IN_WINDOW });

	assert.match(
		head,
		/Session 37<\/a><\/strong> <span class="tl-title tl-ho-text" title="[^"]*">Handing off started<\/span> <a [^>]*>AP-118<\/a>/,
	);
});

test("under the pointer the words say the clock time of the start and how long ago", () => {
	const words = firstElementOf(
		markupOf({ handoffStartedAt: "2026-12-04T11:59:01Z" }),
		"tl-ho-text",
	);

	assert.equal(words.title, "Its handoff started at 11:59:01, 59 s ago.");
});

test("a session that holds nothing says the words in place of 'holds nothing', and is not muted", () => {
	const markup = markupOf({ ...HOLDS_NOTHING, handoffStartedAt: IN_WINDOW });

	assert.match(
		markup,
		/Session 37<\/a><\/strong> <span class="tl-title tl-ho-text" [^>]*>Handing off started<\/span><span class="tl-you".*?<span class="tl-ctx".*?<span class="tl-held"><\/span><span class="sp-rate/,
	);
	assert.doesNotMatch(markup, /holds nothing|tl-quiet/);
});

test("a session whose handoff did not start has no words, and one that holds nothing stays muted", () => {
	const markup = markupOf(HOLDS_NOTHING);

	assert.doesNotMatch(markup, /Handing off started|tl-ho-text/);
	assert.match(markup, /<div class="tl-lane tl-quiet">/);
});

test("with a question that waits, the words come first and the question's after them", () => {
	const head = headOf({ handoffStartedAt: IN_WINDOW, questions: [WAITING] });

	assert.ok(
		head.indexOf("Handing off started") <
			head.indexOf("? waits for your answer"),
	);
	assert.ok(head.indexOf("? waits for your answer") < head.indexOf("held for"));
});

test("a session that holds nothing and waits for an answer says the words, then the question", () => {
	const head = headOf({
		...HOLDS_NOTHING,
		handoffStartedAt: IN_WINDOW,
		questions: [WAITING],
	});

	assert.match(
		head,
		/>Handing off started<\/span><span class="tl-waits"><button [^>]*>\? waits for your answer, for 30 s<\/button><\/span><span class="tl-you".*?<span class="tl-ctx".*?<span class="tl-held"><\/span><span class="sp-rate/,
	);
});

test("a start before the window still has its words, counted from the start", () => {
	const words = firstElementOf(
		markupOf({ handoffStartedAt: BEFORE_WINDOW }),
		"tl-ho-text",
	);

	assert.equal(words.title, "Its handoff started at 11:50:00, 10 min ago.");
});

// The mark in "what happened"

test("a start in the window has a teal, bold ⇥ at its time, which says its clock time and its words", () => {
	const [mark] = handoffMarksOf({ handoffStartedAt: IN_WINDOW });

	assert.equal(mark?.text, "⇥");
	assert.equal(mark?.classes, "tl-ev teal tl-hoev");
	assert.equal(shareOf(mark as Element, "left"), 50);
	assert.equal(mark?.title, "11:59:00 · started its handoff");
});

test("a start before the window has no mark", () => {
	assert.deepEqual(handoffMarksOf({ handoffStartedAt: BEFORE_WINDOW }), []);
});

test("a lane whose handoff did not start has no ⇥", () => {
	assert.deepEqual(handoffMarksOf({}), []);
});

test("a start in the last 6 seconds is new, and one 7 seconds before is not", () => {
	const [recent] = handoffMarksOf({ handoffStartedAt: "2026-12-04T11:59:54Z" });
	const [older] = handoffMarksOf({ handoffStartedAt: "2026-12-04T11:59:53Z" });

	assert.ok(recent?.classes.includes("tl-new"));
	assert.equal(older?.classes.includes("tl-new"), false);
});

test("the ⇥ stands among the marks by its time, after those of its moment", () => {
	const markup = markupOf({
		handoffStartedAt: IN_WINDOW,
		happened: [claimedAt("2026-12-04T11:58:30Z"), claimedAt(IN_WINDOW)],
	});

	const signs = elementsOf(markup, "tl-ev").map(({ text }) => text);

	assert.deepEqual(signs, ["▶", "▶", "⇥"]);
});

test("the ⇥ steps up beside a mark close to it, as the other marks do", () => {
	const markup = markupOf({
		handoffStartedAt: "2026-12-04T11:59:01Z",
		happened: [claimedAt(IN_WINDOW), claimedAt("2026-12-04T11:59:30Z")],
	});

	const [first, handoff, last] = elementsOf(markup, "tl-ev");

	assert.equal(first?.classes, "tl-ev amber");
	assert.equal(handoff?.classes, "tl-ev teal tl-hoev tl-up");
	assert.equal(last?.classes, "tl-ev amber");
});

// The legend

test("the legend says what the ⇥ means, after the note", () => {
	const markup = markupOf({});

	assert.match(
		markup,
		/<span><span class="grey">✎<\/span> note<\/span> <span><span class="teal">⇥<\/span> its handoff started<\/span>/,
	);
});
