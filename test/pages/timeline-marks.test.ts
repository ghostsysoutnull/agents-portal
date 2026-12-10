import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityEntry } from "../../src/pages/activity-answer.ts";
import {
	type Element,
	elementsOf,
	laneOf,
	renderedTimeline,
	shareOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The marks of "what happened" of a lane that did the entries given, in a
// window of 2 minutes that ends at AS_OF.
function marksOf(...happened: ActivityEntry[]) {
	const markup = renderedTimeline(timelineOf([laneOf({ happened })]));
	return elementsOf(markup, "tl-ev");
}

// The markup of the panel's lanes alone, without the rows above them.
function lanesMarkupOf(markup: string): string {
	return markup.slice(markup.indexOf('<div class="tl-lane'));
}

function claimedAt(at: string): ActivityEntry {
	return { at, what: "item-claimed", item: "AP-118", itemTitle: "The title" };
}

test("a mark stands at its time, as a share of the width", () => {
	const [mark] = marksOf(claimedAt("2026-12-04T11:59:00Z"));

	assert.equal(shareOf(mark as Element, "left"), 50);
});

test("a mark at the left edge and one at the right edge stand at 0 and at 100", () => {
	const marks = marksOf(
		claimedAt("2026-12-04T11:58:00Z"),
		claimedAt("2026-12-04T12:00:00Z"),
	);

	assert.deepEqual(
		marks.map((mark) => shareOf(mark, "left")),
		[0, 100],
	);
});

test("each kind of entry has its sign, its colour and its word", () => {
	const at = "2026-12-04T11:59:00Z";
	const kinds: [ActivityEntry["what"], string, string, string][] = [
		["item-claimed", "▶", "amber", "claimed"],
		["item-finished", "✓", "green", "done"],
		["finding-recorded", "◆", "red", "finding"],
		["finding-rejected", "◇", "red", "finding rejected"],
		["finding-withdrawn", "◇", "red", "finding withdrawn"],
		["defect-filed", "▲", "red", "defect"],
		["cause-recorded", "▲", "red", "cause of a defect"],
		["note-added", "✎", "grey", "note"],
		["session-took-lead", "○", "grey", "took the lead"],
		["session-came-back", "○", "grey", "came back"],
		["item-edited", "·", "grey", "change"],
	];

	for (const [what, sign, colour, word] of kinds) {
		const [mark] = marksOf({ at, what } as ActivityEntry);

		assert.deepEqual(
			[mark?.text, mark?.classes.split(" ")[1], mark?.title],
			[sign, colour, `11:59:00 · ${word}`],
			what,
		);
	}
});

test("a commit is a violet disc, and says the ids of its items joined", () => {
	const [mark] = marksOf({
		at: "2026-12-04T11:59:00Z",
		what: "commit-recorded",
		commit: "abc",
		message: "AP-1, AP-2: the message",
		author: "A",
		items: ["AP-1", "AP-2"],
	});

	assert.deepEqual(
		[mark?.text, mark?.classes.split(" ")[1], mark?.title],
		["●", "violet", "11:59:00 · commit · AP-1, AP-2 · AP-1, AP-2: the message"],
	);
});

test("under the pointer a mark says its time, its word, its item and the first of its texts", () => {
	const [mark] = marksOf({
		at: "2026-12-04T11:59:07Z",
		what: "note-added",
		item: "AP-118",
		itemTitle: "The title",
		text: "The note",
	});

	assert.equal(mark?.title, "11:59:07 · note · AP-118 · The note");
});

test("a mark with no item and no text says its time and its word alone", () => {
	const [mark] = marksOf({
		at: "2026-12-04T11:59:07Z",
		what: "session-took-lead",
	});

	assert.equal(mark?.title, "11:59:07 · took the lead");
});

test("the text under the pointer is cut at 140 characters", () => {
	const [mark] = marksOf({
		at: "2026-12-04T11:59:00Z",
		what: "note-added",
		item: "AP-1",
		text: "x".repeat(200),
	});

	assert.equal(mark?.title, `11:59:00 · note · AP-1 · ${"x".repeat(140)}`);
});

test("marks less than 1.6% of the width apart stand in turn higher and lower", () => {
	const marks = marksOf(
		claimedAt("2026-12-04T11:59:00.000Z"),
		claimedAt("2026-12-04T11:59:01.000Z"),
		claimedAt("2026-12-04T11:59:02.000Z"),
		claimedAt("2026-12-04T11:59:03.000Z"),
		claimedAt("2026-12-04T11:59:30.000Z"),
	);

	assert.deepEqual(
		marks.map((mark) => mark.classes.split(" ").slice(2).join(" ")),
		["", "tl-up", "tl-down", "", ""],
	);
});

test("a mark made in the last 6 seconds is new, and one made 7 seconds before is not", () => {
	const marks = marksOf(
		claimedAt("2026-12-04T11:59:00Z"),
		claimedAt("2026-12-04T11:59:53Z"),
		claimedAt("2026-12-04T11:59:54Z"),
	);

	assert.deepEqual(
		marks.map((mark) => mark.classes.includes("tl-new")),
		[false, false, true],
	);
});

test("a lane that did nothing has no marks", () => {
	assert.deepEqual(marksOf(), []);
});

test("the clock times above the lanes stand every 30 seconds with their seconds for 2 minutes", () => {
	const markup = renderedTimeline(timelineOf([laneOf()], { minutes: 2 }));

	const times = elementsOf(markup, "tl-time");

	assert.deepEqual(
		times.map(({ text }) => text),
		["11:58:30", "11:59:00", "11:59:30"],
	);
	assert.deepEqual(
		times.map((time) => shareOf(time, "left")),
		[25, 50, 75],
	);
});

test("the clock times stand every minute for 5 minutes, without seconds", () => {
	const markup = renderedTimeline(timelineOf([laneOf()], { minutes: 5 }));

	assert.deepEqual(
		elementsOf(markup, "tl-time").map(({ text }) => text),
		["11:56", "11:57", "11:58", "11:59"],
	);
});

test("the clock times stand every minute for 10 minutes", () => {
	const markup = renderedTimeline(timelineOf([laneOf()], { minutes: 10 }));

	assert.deepEqual(
		elementsOf(markup, "tl-time").map(({ text }) => text),
		[
			"11:51",
			"11:52",
			"11:53",
			"11:54",
			"11:55",
			"11:56",
			"11:57",
			"11:58",
			"11:59",
		],
	);
});

test("the clock times stand every 5 minutes for 30 minutes", () => {
	const markup = renderedTimeline(timelineOf([laneOf()], { minutes: 30 }));

	assert.deepEqual(
		elementsOf(markup, "tl-time").map(({ text }) => text),
		["11:35", "11:40", "11:45", "11:50", "11:55"],
	);
});

test("a time within 4% of an edge is left out of the clock times, and its thin line stays", () => {
	const nearRight = timelineOf([laneOf()], { asOf: "2026-12-04T12:00:04Z" });
	const nearLeft = timelineOf([laneOf()], { asOf: "2026-12-04T11:59:59Z" });

	const right = renderedTimeline(nearRight);
	const left = renderedTimeline(nearLeft);

	assert.deepEqual(
		elementsOf(right, "tl-time").map(({ text }) => text),
		["11:58:30", "11:59:00", "11:59:30"],
	);
	assert.equal(elementsOf(lanesMarkupOf(right), "tl-tick").length, 4);
	assert.deepEqual(
		elementsOf(left, "tl-time").map(({ text }) => text),
		["11:58:30", "11:59:00", "11:59:30"],
	);
	assert.equal(elementsOf(lanesMarkupOf(left), "tl-tick").length, 4);
});

test("clock times are the time of day alone across midnight, with no date", () => {
	const answer = timelineOf([laneOf()], { asOf: "2026-12-05T00:00:40Z" });

	const markup = renderedTimeline(answer);

	assert.deepEqual(
		elementsOf(markup, "tl-time").map(({ text }) => text),
		["23:59:00", "23:59:30", "00:00:00", "00:00:30"],
	);
});

test("clock times are those of the time zone given", () => {
	const answer = timelineOf([laneOf()], { asOf: "2026-12-04T12:00:00Z" });

	const markup = renderedTimeline(
		answer,
		{ minutes: "2", modelsHidden: false },
		"Asia/Tokyo",
	);

	assert.deepEqual(
		elementsOf(markup, "tl-time").map(({ text }) => text),
		["20:58:30", "20:59:00", "20:59:30"],
	);
});

test("a note of the same work item as a finish, at most a second from it, has no mark", () => {
	const finish: ActivityEntry = {
		at: "2026-12-04T11:59:00Z",
		what: "item-finished",
		item: "AP-118",
	};
	const note = (at: string, item = "AP-118"): ActivityEntry => ({
		at,
		what: "note-added",
		item,
		text: "The closing note",
	});

	const marks = marksOf(
		note("2026-12-04T11:58:59Z"),
		finish,
		note("2026-12-04T11:59:01Z"),
	);

	assert.deepEqual(
		marks.map(({ text }) => text),
		["✓"],
	);
});

test("a note of another work item at the second of a finish keeps its mark", () => {
	const marks = marksOf(
		{ at: "2026-12-04T11:59:00Z", what: "item-finished", item: "AP-118" },
		{ at: "2026-12-04T11:59:00Z", what: "note-added", item: "AP-5", text: "x" },
	);

	assert.deepEqual(
		marks.map(({ text }) => text),
		["✓", "✎"],
	);
});

test("a note of the same work item 2 seconds from a finish keeps its mark", () => {
	const marks = marksOf(
		{
			at: "2026-12-04T11:58:58Z",
			what: "note-added",
			item: "AP-118",
			text: "y",
		},
		{ at: "2026-12-04T11:59:00Z", what: "item-finished", item: "AP-118" },
		{
			at: "2026-12-04T11:59:02Z",
			what: "note-added",
			item: "AP-118",
			text: "x",
		},
	);

	assert.deepEqual(
		marks.map(({ text }) => text),
		["✎", "✓", "✎"],
	);
});

test("a note with no finish in the lane keeps its mark", () => {
	const [mark] = marksOf({
		at: "2026-12-04T11:59:00Z",
		what: "note-added",
		item: "AP-118",
		text: "x",
	});

	assert.equal(mark?.text, "✎");
});

test("what a mark says under the pointer arrives escaped", () => {
	const dirty = `<b>&"'`;
	const markup = renderedTimeline(
		timelineOf([
			laneOf({
				happened: [
					{
						at: "2026-12-04T11:59:00Z",
						what: "commit-recorded",
						commit: "abc",
						message: dirty,
						author: "A",
					},
					{
						at: "2026-12-04T11:59:30Z",
						what: "note-added",
						item: "AP-1",
						text: dirty,
					},
				],
			}),
		]),
	);

	assert.doesNotMatch(markup, /<b>/);
	assert.deepEqual(
		elementsOf(markup, "tl-ev").map(({ title }) => title.split(" · ").pop()),
		[dirty, dirty],
	);
});
