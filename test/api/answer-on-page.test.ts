import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { QuestionWait } from "../../src/api/question-hold.ts";
import { handoffSections } from "./portal.ts";
import { QuestionPortal } from "./question-portal.ts";

// The address at which the Activity page's dialog answers a question.

const API_CALLER = { kind: "api" };
const ANSWERED_ON_PAGE = { kind: "question-answered", actor: API_CALLER };

const asking = { session: 1, text: "Which?", options: ["A", "B"] };

// A hold far longer than any test waits, so that only the answer ends it.
const LONG_WAIT: QuestionWait = {
	hold: Temporal.Duration.from({ seconds: 30 }),
	second: Temporal.Duration.from({ milliseconds: 20 }),
};

// Long enough for the request to be held.
const WHILE_HELD_MS = 100;

// Far under the 1 second of the real portal, far over the 20 ms of a test.
const WELL_WITHIN_A_SECOND_MS = 500;

// Question 1 of AP asked by session 1, with Telegram on.
async function withQuestionAsked(
	context: TestContext,
	timing = {},
): Promise<QuestionPortal> {
	const scene = await QuestionPortal.start(context, timing);
	await scene.ask(asking);
	return scene;
}

function addressOf(question: number | string, project = "AP"): string {
	return `http://127.0.0.1:4270/api/projects/${project}/questions/${question}/answer-on-page`;
}

// The refusals, each before anything is recorded

const MALFORMED: ReadonlyArray<readonly [string, string]> = [
	["no answer", JSON.stringify({})],
	["an answer that is a number", JSON.stringify({ answer: 2 })],
	["an answer of null", JSON.stringify({ answer: null })],
	["a list", "[]"],
	["text that is not JSON", "{not JSON"],
];

for (const [what, body] of MALFORMED) {
	test(`an answer on the page with ${what} is refused with 400, and nothing is recorded`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.portal.request(addressOf(1), {
			method: "POST",
			headers: { "content-type": "application/json" },
			body,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await scene.events(), before);
	});
}

test("an answer on the page whose content type is not JSON is refused with 415, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.portal.request(addressOf(1), {
		method: "POST",
		headers: { "content-type": "text/plain" },
		body: JSON.stringify({ answer: "B" }),
	});

	assert.equal(answer.status, 415);
	assert.deepEqual(await scene.events(), before);
});

test("an answer on the page from another host is refused with 403, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.portal.request(
		"http://evil.example:4270/api/projects/AP/questions/1/answer-on-page",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ answer: "B" }),
		},
	);

	assert.equal(answer.status, 403);
	assert.deepEqual(await scene.events(), before);
});

for (const number of ["1", "abc"]) {
	test(`an answer on the page in a project that is not known is the project's 404, also for the number ${number}`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.portal.post(
			`/projects/NO/questions/${number}/answer-on-page`,
			{ answer: "B" },
		);

		assert.equal(answer.status, 404);
		assert.equal(
			answer.body.refusal,
			"There is no project with the key NO: create it first.",
		);
		assert.deepEqual(await scene.events(), before);
	});
}

for (const number of ["7", "abc", "0", "01", "1.5"]) {
	test(`an answer on the page to question ${number}, which the project does not have, is refused with 404 and the number as given`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.answerOnPage(number, { answer: "B" });

		assert.deepEqual(answer, {
			status: 404,
			body: {
				refusal: `Project AP has no question ${number}: the questions are listed at /api/projects/AP/questions.`,
			},
		});
		assert.deepEqual(await scene.events(), before);
	});
}

const ANSWERS_THAT_DO_NOT_FIT: ReadonlyArray<readonly [string, string]> = [
	["", "The answer is empty: write the answer the human gave."],
	[" \n\t ", "The answer is empty: write the answer the human gave."],
	[
		"b".repeat(2001),
		"The answer is 2,001 characters long and the limit is 2,000: shorten it.",
	],
];

for (const [given, line] of ANSWERS_THAT_DO_NOT_FIT) {
	test(`an answer on the page that does not fit is refused with 400 and its line: ${line}`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.answerOnPage(1, { answer: given });

		assert.deepEqual(answer, { status: 400, body: { refusal: line } });
		assert.deepEqual(await scene.events(), before);
	});
}

// The answer recorded

test("an answer on the page is recorded by no session, with no sign of life, and answered with the question", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();
	scene.atMinute(3);

	const answer = await scene.answerOnPage(1, { answer: "1A, 2B" });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			recorded: true,
			question: {
				number: 1,
				session: 1,
				text: "Which?",
				options: ["A", "B"],
				askedAt: "2026-12-04T12:00:00Z",
				state: "answered",
				answer: "1A, 2B",
				where: "page",
				answeredAt: "2026-12-04T12:03:00Z",
			},
		},
	});
	assert.deepEqual(await scene.kindsAfter(before), [ANSWERED_ON_PAGE]);
});

test("a field the address does not know is ignored, a session included", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.answerOnPage(1, {
		answer: "B",
		session: 2,
		where: "terminal",
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.question.where, "page");
	assert.deepEqual(await scene.kindsAfter(before), [ANSWERED_ON_PAGE]);
});

test("the questions of the project read the answer on the page", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.answerOnPage(1, { answer: "B" });

	const { body } = await scene.portal.get("/projects/AP/questions");

	assert.equal(body.questions[0].answer, "B");
	assert.equal(body.questions[0].where, "page");
});

test("an answer on the page with Telegram off is recorded", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.turnTelegram(false);

	const answer = await scene.answerOnPage(1, { answer: "B" });

	assert.equal(answer.body.recorded, true);
});

test("the same number in another project is that project's question alone", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.portal.post("/projects", { key: "XY", name: "Another project" });
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.portal.post("/projects/XY/questions", asking);

	await scene.answerOnPage(1, { answer: "B" });

	const { body } = await scene.portal.get("/projects/XY/questions");
	assert.equal(body.questions[0].state, "open");
});

// A question no longer open

test("an answer on the page to a question answered at the terminal records nothing, and is answered with the first answer", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.answer(1, { session: 1, answer: "A" });
	const before = await scene.events();

	const answer = await scene.answerOnPage(1, { answer: "B" });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.recorded, false);
	assert.equal(answer.body.question.answer, "A");
	assert.equal(answer.body.question.where, "terminal");
	assert.deepEqual(await scene.events(), before);
});

test("a second answer on the page records nothing, and is answered with the first", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.answerOnPage(1, { answer: "A" });
	const before = await scene.events();

	const answer = await scene.answerOnPage(1, { answer: "B" });

	assert.equal(answer.body.recorded, false);
	assert.equal(answer.body.question.answer, "A");
	assert.equal(answer.body.question.where, "page");
	assert.deepEqual(await scene.events(), before);
});

test("an answer on the page to a question closed by a handoff records nothing, and says why", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await scene.events();

	const answer = await scene.answerOnPage(1, { answer: "B" });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.recorded, false);
	assert.equal(answer.body.question.state, "closed");
	assert.equal(answer.body.question.closedBecause, "handed-off");
	assert.deepEqual(await scene.events(), before);
});

// The session that asked wakes

test("a session that waits for its question is answered with the answer on the page, within the second given", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	const waiting = scene.wait(1);
	await sleep(WHILE_HELD_MS);
	const startedAt = performance.now();

	await scene.answerOnPage(1, { answer: "B" });
	const answer = await waiting;

	assert.equal(answer.status, 200);
	assert.equal(answer.body.question.state, "answered");
	assert.equal(answer.body.question.answer, "B");
	assert.equal(answer.body.question.where, "page");
	assert.ok(performance.now() - startedAt < WELL_WITHIN_A_SECOND_MS);
});
