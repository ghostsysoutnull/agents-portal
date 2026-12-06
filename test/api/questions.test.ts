import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { handoffSections } from "./portal.ts";
import { QuestionPortal } from "./question-portal.ts";

const bySessionOne = { kind: "session", session: 1 };
const bySessionTwo = { kind: "session", session: 2 };
const seenOfSessionOne = { kind: "session-seen", actor: bySessionOne };

const asking = { session: 1, text: "Which?", options: ["A", "B"] };

// Connected, with Telegram on for AP.
async function connected(context: TestContext): Promise<QuestionPortal> {
	const scene = await QuestionPortal.start(context);
	scene.connect();
	return scene;
}

// Connected, with question 1 asked by session 1.
async function withQuestionAsked(
	context: TestContext,
): Promise<QuestionPortal> {
	const scene = await connected(context);
	await scene.ask(asking);
	return scene;
}

// The body's types

const MALFORMED_ASKS: ReadonlyArray<readonly [string, object]> = [
	["no session", { text: "Which?" }],
	["a session 0", { session: 0, text: "Which?" }],
	["a session as text", { session: "1", text: "Which?" }],
	["no text", { session: 1 }],
	["a text that is a number", { session: 1, text: 4 }],
	["options that are not a list", { session: 1, text: "Which?", options: "A" }],
	["an option that is a number", { session: 1, text: "Which?", options: [1] }],
];

for (const [what, body] of MALFORMED_ASKS) {
	test(`an ask with ${what} is refused with 400, and nothing at all is recorded`, async (context) => {
		const scene = await connected(context);
		const before = await scene.events();

		const answer = await scene.ask(body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await scene.events(), before);
	});
}

const MALFORMED_ANSWERS: ReadonlyArray<readonly [string, object]> = [
	["no session", { answer: "B" }],
	["no answer", { session: 1 }],
	["an answer that is a number", { session: 1, answer: 2 }],
];

for (const [what, body] of MALFORMED_ANSWERS) {
	test(`an answer with ${what} is refused with 400, and nothing at all is recorded`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.answer(1, body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await scene.events(), before);
	});
}

test("a field the addresses do not know is ignored", async (context) => {
	const scene = await connected(context);

	const asked = await scene.ask({ ...asking, slice: 1 });
	const answered = await scene.answer(1, { session: 1, answer: "B", item: 2 });

	assert.equal(asked.body.recorded, true);
	assert.equal(answered.body.recorded, true);
});

// Asking: the refusals in their order

test("an ask in a project that is not known is refused with 404, and nothing is recorded", async (context) => {
	const scene = await connected(context);
	const before = await scene.events();

	const answer = await scene.portal.post("/projects/NO/questions", asking);

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"There is no project with the key NO: create it first.",
	);
	assert.deepEqual(await scene.events(), before);
});

test("an ask of a session that is not known is refused with 404 before what the question fits", async (context) => {
	const scene = await connected(context);
	const before = await scene.events();

	const answer = await scene.ask({ session: 9, text: "" });

	assert.deepEqual(answer, {
		status: 404,
		body: {
			refusal:
				"There is no session 9 in project AP: list the project's sessions.",
		},
	});
	assert.deepEqual(await scene.events(), before);
});

test("an ask of a session that has ended is refused with 409, and nothing is recorded", async (context) => {
	const scene = await connected(context);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await scene.events();

	const answer = await scene.ask(asking);

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /has handed off and ended/);
	assert.deepEqual(await scene.events(), before);
});

const QUESTIONS_THAT_DO_NOT_FIT: ReadonlyArray<readonly [object, string]> = [
	[{ text: " " }, "The question's text is empty: write the question."],
	[
		{ text: "a".repeat(10_001) },
		"The question's text is 10,001 characters long and the limit is 10,000: shorten it.",
	],
	[
		{ options: ["A", "B", "C", "D", "E", "F", "G", "H", "Z"] },
		"A question has at most 8 options, and this one has 9.",
	],
	[
		{ options: ["A", "B\nC"] },
		'An option is 1 to 10 characters on one line, and "B\nC" is not.',
	],
	[{ options: ["A", "B", "A"] }, 'The option "A" is given twice.'],
];

for (const [changed, line] of QUESTIONS_THAT_DO_NOT_FIT) {
	test(`a question that does not fit is refused with 400 and its line, after the sign of life: ${line}`, async (context) => {
		const scene = await connected(context);
		const before = await scene.events();

		const answer = await scene.ask({ ...asking, ...changed });

		assert.deepEqual(answer, { status: 400, body: { refusal: line } });
		assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
	});
}

// Asking: what is recorded

test("an ask with the switch off records nothing but the sign of life, and says off", async (context) => {
	const scene = await connected(context);
	scene.turnTelegram(false);
	const before = await scene.events();

	const answer = await scene.ask(asking);

	assert.deepEqual(answer, {
		status: 200,
		body: { recorded: false, because: "off" },
	});
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

const NOT_CONNECTED_PORTALS: ReadonlyArray<
	readonly [string, (context: TestContext) => Promise<QuestionPortal>]
> = [
	["with no connection's file", (context) => QuestionPortal.start(context)],
	[
		"with a file that cannot be read",
		async (context) => {
			const scene = await QuestionPortal.start(context);
			scene.writeUnreadableFile();
			return scene;
		},
	],
	[
		"put together with no Telegram",
		(context) => QuestionPortal.startWithoutTelegram(context),
	],
];

for (const [what, startPortal] of NOT_CONNECTED_PORTALS) {
	test(`an ask on a portal ${what} records nothing but the sign of life, and says not connected`, async (context) => {
		const scene = await startPortal(context);
		const before = await scene.events();

		const answer = await scene.ask(asking);

		assert.deepEqual(answer, {
			status: 200,
			body: { recorded: false, because: "not-connected" },
		});
		assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
	});
}

test("an ask while connected and on records the question, and answers it", async (context) => {
	const scene = await connected(context);
	const before = await scene.events();

	const answer = await scene.ask(asking);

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
				state: "open",
			},
		},
	});
	assert.deepEqual((await scene.events()).slice(before.length), [
		{ kind: "session-seen", actor: bySessionOne, details: {} },
		{
			kind: "question-asked",
			actor: bySessionOne,
			details: { question: 1, text: "Which?", options: ["A", "B"] },
		},
	]);
});

test("options left out are an empty list", async (context) => {
	const scene = await connected(context);

	const answer = await scene.ask({ session: 1, text: "Which?" });

	assert.deepEqual(answer.body.question.options, []);
});

test("a session taken for dead that asks comes back, regains its work item, and the question has it", async (context) => {
	const scene = await connected(context);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	scene.atMinute(40);

	const answer = await scene.ask(asking);

	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
	assert.equal(answer.body.question.item, "AP-1");
});

// Answering: the refusals in their order

test("an answer of a session that is not known is refused with 404 before a question that is not known", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.answer(7, { session: 9, answer: "B" });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
	assert.deepEqual(await scene.events(), before);
});

test("an answer of a session that has ended is refused with 409, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await scene.events();

	const answer = await scene.answer(1, { session: 1, answer: "B" });

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /has handed off and ended/);
	assert.deepEqual(await scene.events(), before);
});

test("an answer to a question the project does not have is refused with 404 and its line, after the sign of life", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.answer(7, { session: 1, answer: "B" });

	assert.deepEqual(answer, {
		status: 404,
		body: {
			refusal:
				"Project AP has no question 7: the questions are listed at /api/projects/AP/questions.",
		},
	});
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

for (const number of ["abc", "0", "01", "1.5"]) {
	test(`an answer to question ${number} is refused with 404, quoting it as given, after the sign of life`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.answer(number, { session: 1, answer: "B" });

		assert.equal(answer.status, 404);
		assert.equal(
			answer.body.refusal,
			`Project AP has no question ${number}: the questions are listed at /api/projects/AP/questions.`,
		);
		assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
	});
}

test("an answer to a question another session asked is refused with 409 and its line, before what the answer fits", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.answer(1, { session: 2, answer: "" });

	assert.deepEqual(answer, {
		status: 409,
		body: {
			refusal:
				"Question 1 was asked by session 1: only session 1 gives its answer.",
		},
	});
	assert.deepEqual(await scene.kindsAfter(before), [
		{ kind: "session-seen", actor: bySessionTwo },
	]);
});

const ANSWERS_THAT_DO_NOT_FIT: ReadonlyArray<readonly [string, string]> = [
	[" \n ", "The answer is empty: write the answer the human gave."],
	[
		"b".repeat(2001),
		"The answer is 2,001 characters long and the limit is 2,000: shorten it.",
	],
];

for (const [given, line] of ANSWERS_THAT_DO_NOT_FIT) {
	test(`an answer that does not fit is refused with 400 and its line, after the sign of life: ${line}`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.answer(1, { session: 1, answer: given });

		assert.deepEqual(answer, { status: 400, body: { refusal: line } });
		assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
	});
}

// Answering: what is recorded

test("an answer at the terminal is recorded, and the question is answered with it", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();
	scene.atMinute(3);

	const answer = await scene.answer(1, { session: 1, answer: "B" });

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
				answer: "B",
				where: "terminal",
				answeredAt: "2026-12-04T12:03:00Z",
			},
		},
	});
	assert.deepEqual((await scene.events()).slice(before.length), [
		{ kind: "session-seen", actor: bySessionOne, details: {} },
		{
			kind: "question-answered",
			actor: bySessionOne,
			details: { question: 1, answer: "B", where: "terminal" },
		},
	]);
});

test("an answer to a question answered on Telegram records nothing but the sign of life, and holds the first answer", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.answerOnTelegram(1, "A");
	const before = await scene.events();

	const answer = await scene.answer(1, { session: 1, answer: "B" });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.recorded, false);
	assert.equal(answer.body.question.answer, "A");
	assert.equal(answer.body.question.where, "telegram");
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

test("an answer to a question closed by a turn off says so, since the switch is not read", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.turnTelegram(false);

	const answer = await scene.answer(1, { session: 1, answer: "B" });

	assert.equal(answer.body.recorded, false);
	assert.equal(answer.body.question.state, "closed");
	assert.equal(answer.body.question.closedBecause, "switched-off");
});

// Reading

test("the questions of a project are read in the order of their numbers, each with its state", async (context) => {
	const scene = await connected(context);
	await scene.ask({ session: 1, text: "First?" });
	await scene.ask({ session: 1, text: "Second?" });
	await scene.ask({ session: 2, text: "Third?" });
	await scene.answer(3, { session: 2, answer: "Yes." });

	const answer = await scene.portal.get("/projects/AP/questions");

	assert.equal(answer.status, 200);
	assert.deepEqual(
		answer.body.questions.map(
			({ number, text, state }: Record<string, unknown>) => ({
				number,
				text,
				state,
			}),
		),
		[
			{ number: 1, text: "First?", state: "closed" },
			{ number: 2, text: "Second?", state: "open" },
			{ number: 3, text: "Third?", state: "answered" },
		],
	);
	assert.equal(answer.body.questions[0].closedBecause, "asked-again");
});

test("the questions of a project that is not known are refused with 404", async (context) => {
	const scene = await connected(context);

	const answer = await scene.portal.get("/projects/NO/questions");

	assert.equal(answer.status, 404);
});

test("reading the questions with a session in the query is its sign of life", async (context) => {
	const scene = await connected(context);
	const before = await scene.events();

	await scene.portal.get("/projects/AP/questions?session=1");

	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});
