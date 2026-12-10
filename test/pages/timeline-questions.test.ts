import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityEntry } from "../../src/pages/activity-answer.ts";
import type {
	TimelineQuestionAnswer,
	TimelineSessionAnswer,
} from "../../src/pages/timeline-answer.ts";
import {
	elementsOf,
	laneOf,
	renderedTimeline,
	shareOf,
	timelineOf,
} from "./timeline-fixtures.ts";

// The window is 2 minutes long and ends at 12:00:00, so a second of it is
// 100 / 120 of the width, and 11:59:00 stands at 50.
const IN_WINDOW = "2026-12-04T11:59:00Z";
const LATER = "2026-12-04T11:59:30Z";

function askedAt(
	at: string,
	changes: Partial<TimelineQuestionAnswer> = {},
): TimelineQuestionAnswer {
	return {
		number: 47,
		text: "Shall I go on?",
		askedAt: at,
		state: "open",
		...changes,
	};
}

function answeredAt(
	asked: string,
	answered: string,
	changes: Partial<TimelineQuestionAnswer> = {},
): TimelineQuestionAnswer {
	return askedAt(asked, {
		state: "answered",
		answer: "Yes",
		where: "terminal",
		answeredAt: answered,
		...changes,
	});
}

function closedAt(
	asked: string,
	closed: string,
	changes: Partial<TimelineQuestionAnswer> = {},
): TimelineQuestionAnswer {
	return askedAt(asked, { state: "closed", closedAt: closed, ...changes });
}

function markupOf(...questions: TimelineQuestionAnswer[]): string {
	return renderedTimeline(timelineOf([laneOf({ questions })]));
}

function bandsOf(...questions: TimelineQuestionAnswer[]) {
	return elementsOf(markupOf(...questions), "tl-wait");
}

function marksOf(...questions: TimelineQuestionAnswer[]) {
	return elementsOf(markupOf(...questions), "tl-q");
}

// Band

test("the band of a question answered in the window runs from its asking to its answer", () => {
	const [band] = bandsOf(answeredAt(IN_WINDOW, LATER));

	assert.equal(shareOf(band as never, "left"), 50);
	assert.equal(shareOf(band as never, "width"), 25);
	assert.equal(band?.classes, "tl-wait");
});

test("the band of a question asked before the window begins at the left edge", () => {
	const [band] = bandsOf(answeredAt("2026-12-04T11:50:00Z", IN_WINDOW));

	assert.equal(shareOf(band as never, "left"), 0);
	assert.equal(shareOf(band as never, "width"), 50);
});

test("the band of a question that waits is open and goes 20 seconds past the right edge", () => {
	const [band] = bandsOf(askedAt(LATER));

	assert.equal(band?.classes, "tl-wait tl-open");
	assert.equal(shareOf(band as never, "left"), 75);
	assert.ok(
		Math.abs(shareOf(band as never, "width") - (25 + 100 / 6)) < 0.001,
		band?.style,
	);
});

test("a question closed with no answer has a band that is not open", () => {
	const [band] = bandsOf(closedAt(IN_WINDOW, LATER));

	assert.equal(band?.classes, "tl-wait");
});

test("a question asked and answered in the same second has a band with no width", () => {
	const [band] = bandsOf(answeredAt(IN_WINDOW, IN_WINDOW));

	assert.equal(shareOf(band as never, "width"), 0);
});

test("the pointer over a band says the question, how long it waited and its first line", () => {
	const [band] = bandsOf(answeredAt(IN_WINDOW, LATER));

	assert.equal(band?.title, "Question 47 · waited 30 s · Shall I go on?");
});

test("a question that waits and was asked in the window is counted to the answer's time", () => {
	const [band] = bandsOf(askedAt(LATER));

	assert.equal(band?.title, "Question 47 · waited 30 s · Shall I go on?");
});

test("a question that waits and was asked before the window is counted from its asking, not from the left edge", () => {
	const [band] = bandsOf(askedAt("2026-12-04T11:50:00Z"));

	assert.equal(band?.title, "Question 47 · waited 10 min · Shall I go on?");
});

test("the cut at 140 characters counts characters outside the basic plane as one", () => {
	const text = `${"a".repeat(139)}😀zzz`;

	const [band] = bandsOf(askedAt(IN_WINDOW, { text }));

	assert.equal(
		band?.title,
		`Question 47 · waited 1 min · ${"a".repeat(139)}😀`,
	);
});

test("the cut of an answer at 140 characters counts characters outside the basic plane as one", () => {
	const answer = `${"b".repeat(139)}😀zzz`;

	const [, end] = marksOf(answeredAt(IN_WINDOW, LATER, { answer }));

	assert.equal(
		end?.title,
		`11:59:30 · Question 47 answered at the terminal: ${"b".repeat(139)}😀`,
	);
});

test("the cut of a mark of what happened at 140 characters counts characters outside the basic plane as one", () => {
	const text = `${"c".repeat(139)}😀zzz`;
	const happened: ActivityEntry[] = [
		{ at: IN_WINDOW, what: "note-added", item: "AP-118", text },
	];

	const [mark] = elementsOf(
		renderedTimeline(timelineOf([laneOf({ happened })])),
		"tl-ev",
	);

	assert.equal(mark?.title, `11:59:00 · note · AP-118 · ${"c".repeat(139)}😀`);
});

test("a question closed by asking again has its band to its closing and no end mark", () => {
	const [band] = bandsOf(
		closedAt(IN_WINDOW, LATER, { closedBecause: "asked-again" }),
	);
	const marks = marksOf(
		closedAt(IN_WINDOW, LATER, { closedBecause: "asked-again" }),
	);

	assert.equal(shareOf(band as never, "width"), 25);
	assert.deepEqual(
		marks.map(({ text }) => text),
		["?"],
	);
});

test("a question closed because its session was found dead ends in a ×", () => {
	const marks = marksOf(
		closedAt(IN_WINDOW, LATER, { closedBecause: "found-dead" }),
	);

	assert.deepEqual(
		marks.map(({ text }) => text),
		["?", "×"],
	);
});

test("the waiting is counted from the asking, also when that is before the window", () => {
	const [band] = bandsOf(answeredAt("2026-12-04T11:50:00Z", IN_WINDOW));

	assert.equal(band?.title, "Question 47 · waited 9 min · Shall I go on?");
});

test("the first line of a text that starts with a blank line is shown, without the blank", () => {
	const text = "\n  \n  Which way?\nThe second line";

	const [band] = bandsOf(askedAt(IN_WINDOW, { text }));

	assert.equal(band?.title, "Question 47 · waited 1 min · Which way?");
});

test("a text that ends in a line break shows its line", () => {
	const [band] = bandsOf(askedAt(IN_WINDOW, { text: "Which way?\n" }));

	assert.equal(band?.title, "Question 47 · waited 1 min · Which way?");
});

test("a text of white space alone leaves its first line out", () => {
	const [band] = bandsOf(askedAt(IN_WINDOW, { text: " \n " }));

	assert.equal(band?.title, "Question 47 · waited 1 min");
});

test("only the first 140 characters of the first line are shown", () => {
	const [band] = bandsOf(askedAt(IN_WINDOW, { text: "a".repeat(200) }));

	assert.equal(band?.title, `Question 47 · waited 1 min · ${"a".repeat(140)}`);
});

test("the text under the pointer is escaped", () => {
	const text = `<b onclick="x">&</b>`;
	const markup = markupOf(askedAt(IN_WINDOW, { text }));

	assert.equal(markup.includes("<b onclick"), false);
	assert.equal(
		elementsOf(markup, "tl-wait")[0]?.title,
		`Question 47 · waited 1 min · ${text}`,
	);
});

// The "?"

test("a question asked in the window has a ? where it was asked", () => {
	const [asked] = marksOf(askedAt(IN_WINDOW));

	assert.equal(asked?.text, "?");
	assert.equal(shareOf(asked as never, "left"), 50);
	assert.equal(asked?.title, "11:59:00 · Question 47 asked · Shall I go on?");
});

test("a question asked before the window has no ?", () => {
	const marks = marksOf(askedAt("2026-12-04T11:50:00Z"));

	assert.deepEqual(marks, []);
});

test("a question asked at the window's first moment has its ? at the left edge", () => {
	const [asked] = marksOf(askedAt("2026-12-04T11:58:00Z"));

	assert.equal(shareOf(asked as never, "left"), 0);
});

// The end

test("a question answered at the terminal ends in a ↵ that says so", () => {
	const [, end] = marksOf(answeredAt(IN_WINDOW, LATER));

	assert.equal(end?.text, "↵");
	assert.equal(shareOf(end as never, "left"), 75);
	assert.equal(
		end?.title,
		"11:59:30 · Question 47 answered at the terminal: Yes",
	);
});

test("a question answered on Telegram says so", () => {
	const [, end] = marksOf(
		answeredAt(IN_WINDOW, LATER, { where: "telegram", answer: "No" }),
	);

	assert.equal(end?.title, "11:59:30 · Question 47 answered on Telegram: No");
});

test("a question answered on the page says so", () => {
	const [, end] = marksOf(
		answeredAt(IN_WINDOW, LATER, { where: "page", answer: "1A, 2B" }),
	);

	assert.equal(
		end?.title,
		"11:59:30 · Question 47 answered on the page: 1A, 2B",
	);
});

test("a question closed with no answer ends in a ×", () => {
	const [, end] = marksOf(closedAt(IN_WINDOW, LATER));

	assert.equal(end?.text, "×");
	assert.equal(end?.title, "11:59:30 · Question 47 closed with no answer");
});

test("a question that waits has no end mark", () => {
	const marks = marksOf(askedAt(IN_WINDOW));

	assert.deepEqual(
		marks.map(({ text }) => text),
		["?"],
	);
});

test("only the first 140 characters of an answer are shown", () => {
	const [, end] = marksOf(
		answeredAt(IN_WINDOW, LATER, { answer: "b".repeat(300) }),
	);

	assert.equal(
		end?.title,
		`11:59:30 · Question 47 answered at the terminal: ${"b".repeat(140)}`,
	);
});

test("the answer under the pointer is escaped", () => {
	const answer = `<i>"&'</i>`;
	const markup = markupOf(answeredAt(IN_WINDOW, LATER, { answer }));

	assert.equal(markup.includes("<i>\"&'"), false);
	assert.equal(
		elementsOf(markup, "tl-q")[1]?.title,
		`11:59:30 · Question 47 answered at the terminal: ${answer}`,
	);
});

test("a question asked and answered in the same second has its end mark after its ?, on it", () => {
	const marks = marksOf(answeredAt(IN_WINDOW, IN_WINDOW));

	assert.deepEqual(
		marks.map(({ text }) => text),
		["?", "↵"],
	);
	assert.equal(
		shareOf(marks[0] as never, "left"),
		shareOf(marks[1] as never, "left"),
	);
});

test("a question asked earlier and answered in the window has only its end mark", () => {
	const marks = marksOf(answeredAt("2026-12-04T11:50:00Z", LATER));

	assert.deepEqual(
		marks.map(({ text }) => text),
		["↵"],
	);
});

// New

test("a ? is new when it was asked in the last 6 seconds, and not before", () => {
	const [recent] = marksOf(askedAt("2026-12-04T11:59:54Z"));
	const [older] = marksOf(askedAt("2026-12-04T11:59:53Z"));

	assert.ok(recent?.classes.split(" ").includes("tl-new"));
	assert.equal(older?.classes.split(" ").includes("tl-new"), false);
});

test("the end of a question is new by its own time", () => {
	const [asked, end] = marksOf(answeredAt(IN_WINDOW, "2026-12-04T11:59:58Z"));

	assert.equal(asked?.classes.split(" ").includes("tl-new"), false);
	assert.ok(end?.classes.split(" ").includes("tl-new"));
});

// Stepping

test("the marks of a question do not step, and do not make the marks beside them step", () => {
	const claimed = (at: string): ActivityEntry => ({
		at,
		what: "item-claimed",
		item: "AP-118",
		itemTitle: "The title",
	});
	const happened = [claimed(IN_WINDOW), claimed("2026-12-04T11:59:01Z")];
	const classesOf = (questions: TimelineQuestionAnswer[]) =>
		elementsOf(
			renderedTimeline(timelineOf([laneOf({ happened, questions })])),
			"tl-ev",
		)
			.filter(({ classes }) => !classes.includes("tl-q"))
			.map(({ classes }) => classes);

	const without = classesOf([]);
	const marks = classesOf([answeredAt(IN_WINDOW, "2026-12-04T11:59:01Z")]);

	assert.deepEqual(marks, without);
	assert.ok(without[1]?.includes("tl-up"));
	for (const mark of marksOf(answeredAt(IN_WINDOW, IN_WINDOW))) {
		assert.equal(/tl-(up|down)/.test(mark.classes), false);
	}
});

// The lane's head

// The words of the head's opener of a question that waits.
function headWaitsOf(lane: TimelineSessionAnswer): string[] {
	const markup = renderedTimeline(timelineOf([lane]));
	return [
		...markup.matchAll(
			/<span class="tl-waits"><button [^>]*>([^<]*)<\/button><\/span>/g,
		),
	].map(([, text]) => text ?? "");
}

// The head's opener of question 47, with its words.
function openerOf(words: string): string {
	return `<span class="tl-waits"><button type="button" class="q-open" data-question="47" title="Open question 47 and answer it">${words}</button></span>`;
}

test("the head of a session with a question that waits says for how long, counted from its asking", () => {
	const lane = laneOf({ questions: [askedAt("2026-12-04T11:59:35Z")] });

	assert.deepEqual(headWaitsOf(lane), ["? waits for your answer, for 25 s"]);
});

test("the head says it before 'held for', and the words stand nowhere else in the lane", () => {
	const lane = laneOf({ questions: [askedAt(LATER)] });

	const markup = renderedTimeline(timelineOf([lane]));
	const head = /<div class="tl-who">[\s\S]*?<\/div>/.exec(markup)?.[0] ?? "";
	const laneMarkup =
		/<div class="tl-lane[\s\S]*?<\/div>\n<\/div>/.exec(markup)?.[0] ?? "";

	assert.ok(head.includes("? waits for your answer, for 30 s"));
	assert.equal(laneMarkup.split("? waits for your answer").length, 2);

	assert.ok(head.indexOf("? waits for your answer") < head.indexOf("tl-you"));
	assert.ok(head.indexOf("tl-ctx") < head.indexOf("tl-held muted"));
});

test("the head of a session that holds nothing says it after 'holds nothing'", () => {
	const lane = laneOf({
		questions: [askedAt(LATER)],
		item: undefined,
		heldSince: undefined,
	});

	const markup = renderedTimeline(timelineOf([lane]));

	assert.ok(
		markup.includes(
			`<span class="muted">holds nothing</span>${openerOf("? waits for your answer, for 30 s")}<span class="tl-you"></span><span class="tl-ctx"></span><span class="tl-held"></span><span class="sp-rate`,
		),
	);
});

test("the head says nothing of a question that was answered or closed", () => {
	const lane = laneOf({
		questions: [
			closedAt(LATER, LATER),
			answeredAt(IN_WINDOW, LATER, { number: 48 }),
		],
	});

	assert.deepEqual(headWaitsOf(lane), []);
});

test("the head counts a question asked before the window from its asking", () => {
	const lane = laneOf({ questions: [askedAt("2026-12-04T11:50:00Z")] });

	assert.deepEqual(headWaitsOf(lane), ["? waits for your answer, for 10 min"]);
});

// The legend

test("the legend says what the band and the marks of a question mean, before its last sentence", () => {
	const markup = markupOf();

	assert.match(
		markup,
		/<span class="tl-waits">\?<\/span> a question waits for your answer, to its answer <span class="tl-waits">↵<\/span><\/span><span>The right edge is now\./,
	);
	assert.ok(
		markup.indexOf("it reported in the last 15 seconds") <
			markup.indexOf("a question waits"),
	);
});
