import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityAnswer,
	WaitingQuestionAnswer,
} from "../../src/pages/activity-answer.ts";
import type { StartedWorkItem } from "../../src/pages/work-answer.ts";
import { activityViewWithoutTimeline } from "./timeline-fixtures.ts";

// What the Activity page renders of the questions that wait: the opener in
// "Work", the data the dialog reads, and the dialog's fixed lines.

const AS_OF = "2026-12-04T12:00:00Z";

const QUESTION: WaitingQuestionAnswer = {
	number: 63,
	session: 48,
	item: "AP-119",
	itemTitle: "Answer on the page",
	text: "1. Which?\nA. The page\nZ. All starred",
	options: ["A", "Z"],
	askedAt: "2026-12-04T11:57:00Z",
};

const HELD_AND_WAITING: StartedWorkItem = {
	id: "AP-119",
	kind: "feature",
	title: "Answer on the page",
	heldBy: 48,
	heldSince: "2026-12-04T11:46:00Z",
	question: { number: 63, askedAt: "2026-12-04T11:57:00Z" },
	last: {
		at: "2026-12-04T11:46:00Z",
		what: "item-claimed",
		session: 48,
		item: "AP-119",
	},
};

function pageOf(changes: Partial<ActivityAnswer> = {}): string {
	const answer: ActivityAnswer = {
		asOf: AS_OF,
		telegram: { connected: false, on: false },
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
		...changes,
	};
	return activityViewWithoutTimeline(
		{ key: "AP", name: "Agents Portal" },
		answer,
		"UTC",
	)
		.render()
		.toString();
}

// The markup of the element that holds the data, and the data it holds.
function dataOf(page: string): { markup: string; data: unknown } {
	const markup =
		/<script type="application\/json" id="waiting-questions">([\s\S]*?)<\/script>/.exec(
			page,
		)?.[1] ?? "";
	return { markup, data: JSON.parse(markup) };
}

function mainOf(page: string): string {
	return /<main class="wide">[\s\S]*<\/main>/.exec(page)?.[0] ?? "";
}

// The openers in "Work"

test("a held work item whose session waits says so under who holds it, in words that open the question", () => {
	const page = pageOf({
		work: { started: [HELD_AND_WAITING], doneToday: [], open: 0 },
	});

	assert.ok(
		page.includes(
			'<div class="said muted">for 14 min</div><div class="said"><button type="button" class="q-open" data-question="63" title="Open question 63 and answer it">waits for you for 3 min</button></div></td>',
		),
	);
});

test("a held work item whose session does not wait has no opener", () => {
	const { question: _question, ...notWaiting } = HELD_AND_WAITING;

	const page = pageOf({
		work: { started: [notWaiting], doneToday: [], open: 0 },
	});

	assert.ok(!page.includes("waits for you"));
	assert.ok(!page.includes('class="q-open"'));
});

// The data

test("the questions that wait are in <main>, as the dialog shows them", () => {
	const page = pageOf({ questions: [QUESTION] });

	assert.ok(mainOf(page).includes('id="waiting-questions"'));
	assert.deepEqual(dataOf(page).data, [
		{
			number: 63,
			session: 48,
			about: "session 48, on AP-119 (Answer on the page) · waits for 3 min",
			text: "1. Which?\nA. The page\nZ. All starred",
		},
	]);
});

test("a question of a session that held nothing says nothing of a work item", () => {
	const { item: _item, itemTitle: _title, ...onNothing } = QUESTION;

	const [question] = dataOf(pageOf({ questions: [onNothing] })).data as {
		about: string;
	}[];

	assert.equal(question?.about, "session 48 · waits for 3 min");
});

test("a question asked with no options is given to the dialog as one asked with them", () => {
	const withOptions = dataOf(pageOf({ questions: [QUESTION] })).data;

	const withNone = dataOf(
		pageOf({ questions: [{ ...QUESTION, options: [] }] }),
	).data;

	assert.deepEqual(withNone, withOptions);
});

test("with no question that waits the data is an empty list", () => {
	assert.deepEqual(dataOf(pageOf()).data, []);
});

test("a text that holds </script> cannot end the element: each < is written \\u003c", () => {
	const text = "Is </script><b>this</b> safe?";

	const { markup, data } = dataOf(
		pageOf({ questions: [{ ...QUESTION, text }] }),
	);

	assert.ok(!markup.includes("<"));
	assert.ok(markup.includes("\\u003c/script>\\u003cb>this\\u003c/b>"));
	assert.equal((data as { text: string }[])[0]?.text, text);
});

test("several questions are in the data in the answer's order", () => {
	const page = pageOf({
		questions: [QUESTION, { ...QUESTION, number: 64, session: 50 }],
	});

	const numbers = (dataOf(page).data as { number: number }[]).map(
		({ number }) => number,
	);
	assert.deepEqual(numbers, [63, 64]);
});

// The dialog

test("the dialog stands outside <main>, with the address of the project's questions", () => {
	const page = pageOf();

	assert.ok(!mainOf(page).includes("<dialog"));
	assert.ok(
		page.includes(
			'<dialog class="q-dialog" id="q-dialog" data-questions-address="/api/projects/AP/questions">',
		),
	);
});

test("the dialog has its close button and its fixed lines, word for word", () => {
	const page = pageOf();

	assert.ok(
		page.includes(
			'<button type="button" class="q-close" aria-label="Close" title="Close">×</button>',
		),
	);
	assert.ok(
		page.includes(
			">Click an option to answer. It goes to the session that asked, as if typed at its terminal.</p>",
		),
	);
	assert.ok(
		page.includes(
			'>Answer at the terminal of <span class="q-session"></span>.</p>',
		),
	);
	assert.ok(
		page.includes(
			'>Question <span class="q-number"></span> is no longer open.</p>',
		),
	);
});

test("the dialog's script comes after the dialog, so it finds it", () => {
	const page = pageOf();

	const dialogAt = page.indexOf("<dialog");
	const scriptAt = page.indexOf('document.getElementById("q-dialog")');
	assert.ok(dialogAt >= 0 && scriptAt > dialogAt);
});

test("the page's answer is given up on after 20 seconds, as the switch's turn is", () => {
	assert.ok(pageOf().includes("const ANSWER_CALL_LIMIT_MS = 20000;"));
});
