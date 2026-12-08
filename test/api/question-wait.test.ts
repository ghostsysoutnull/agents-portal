import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
	type QuestionWait,
	questionWaitFor,
} from "../../src/api/question-hold.ts";
import type { PortalTiming } from "./portal.ts";
import { QuestionPortal } from "./question-portal.ts";

const bySessionOne = { kind: "session", session: 1 };
const seenOfSessionOne = { kind: "session-seen", actor: bySessionOne };

const asking = { session: 1, text: "Which?", options: ["A", "B"] };

const SHORT_WAIT: QuestionWait = {
	hold: Temporal.Duration.from({ milliseconds: 300 }),
	second: Temporal.Duration.from({ milliseconds: 20 }),
};

// A hold far longer than any test waits, so that only a closed question or
// a hang-up ends it.
const LONG_WAIT: QuestionWait = {
	hold: Temporal.Duration.from({ seconds: 30 }),
	second: Temporal.Duration.from({ milliseconds: 20 }),
};

// Long enough for the request to be held, short against the long hold.
const WHILE_HELD_MS = 100;
const WELL_WITHIN_THE_HOLD_MS = 2000;

// Node's timers can fire about a millisecond early.
const TIMER_MARGIN_MS = 5;

// Far under the 1 second of the real portal, far over the 20 ms of a test.
const WELL_WITHIN_A_SECOND_MS = 500;

// Connected, with Telegram on for AP and question 1 asked by session 1.
async function withQuestionAsked(
	context: TestContext,
	timing: PortalTiming = { questionWait: SHORT_WAIT },
): Promise<QuestionPortal> {
	const scene = await QuestionPortal.start(context, timing);
	scene.connect();
	await scene.ask(asking);
	return scene;
}

// How long a call took, and what it answered.
async function timed<T>(
	call: Promise<T>,
): Promise<{ answer: T; elapsedMs: number }> {
	const startedAt = performance.now();
	const answer = await call;
	return { answer, elapsedMs: performance.now() - startedAt };
}

// The refusals, each before anything is recorded

test("a wait whose content type is not JSON is refused with 415, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.wait(1, {
		headers: { "content-type": "text/plain" },
	});

	assert.equal(answer.status, 415);
	assert.deepEqual(await scene.events(), before);
});

for (const [what, body] of [
	["not JSON", "{not JSON"],
	["a list", "[]"],
]) {
	test(`a wait whose body is ${what} is refused with 400, and nothing is recorded`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.wait(1, { body });

		assert.equal(answer.status, 400);
		assert.deepEqual(await scene.events(), before);
	});
}

for (const number of ["1", "abc"]) {
	test(`a wait in a project that is not known is the project's 404, also for the number ${number}`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.wait(number, { project: "NO" });

		assert.equal(answer.status, 404);
		assert.equal(
			answer.body.refusal,
			"There is no project with the key NO: create it first.",
		);
		assert.deepEqual(await scene.events(), before);
	});
}

for (const number of ["7", "abc", "0", "01", "1.5"]) {
	test(`a wait for the question ${number}, which the project does not have, is refused with 404 and the number as given`, async (context) => {
		const scene = await withQuestionAsked(context);
		const before = await scene.events();

		const answer = await scene.wait(number);

		assert.deepEqual(answer, {
			status: 404,
			body: {
				refusal: `Project AP has no question ${number}: the questions are listed at /api/projects/AP/questions.`,
			},
		});
		assert.deepEqual(await scene.events(), before);
	});
}

test("a field the waiting address does not know is ignored, a session included", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await scene.wait(1, {
		body: JSON.stringify({ session: 2, slice: 1 }),
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

test("the same number in another project is that project's question alone", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.portal.post("/projects", { key: "XY", name: "Another project" });
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	scene.turnTelegram(true, "XY");
	await scene.portal.post("/projects/XY/questions", {
		session: 1,
		text: "Which of XY?",
	});
	scene.answerOnTelegram(1, "B");

	const ofAP = await scene.wait(1);
	const ofXY = await scene.wait(1, { project: "XY" });

	assert.equal(ofAP.body.question.text, "Which?");
	assert.equal(ofAP.body.question.state, "answered");
	assert.equal(ofXY.body.question.text, "Which of XY?");
	assert.equal(ofXY.body.question.state, "open");
});

// A question that is not open is answered at once

test("a wait for an answered question is answered at once with it, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	scene.answerOnTelegram(1, "B");
	const before = await scene.events();

	const { answer, elapsedMs } = await timed(scene.wait(1));

	assert.equal(answer.status, 200);
	assert.equal(answer.body.question.state, "answered");
	assert.equal(answer.body.question.answer, "B");
	assert.ok(elapsedMs < WELL_WITHIN_THE_HOLD_MS);
	assert.deepEqual(await scene.events(), before);
});

test("a wait for a question closed as asked-again is answered at once with it, and nothing is recorded", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	await scene.ask(asking);
	const before = await scene.events();

	const { answer, elapsedMs } = await timed(scene.wait(1));

	assert.equal(answer.body.question.closedBecause, "asked-again");
	assert.ok(elapsedMs < WELL_WITHIN_THE_HOLD_MS);
	assert.deepEqual(await scene.events(), before);
});

test("a wait for a question closed as found-dead is answered at once, and records no sign of life", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	scene.atMinute(31);
	const before = await scene.events();

	const { answer, elapsedMs } = await timed(scene.wait(1));

	assert.equal(answer.body.question.closedBecause, "found-dead");
	assert.ok(elapsedMs < WELL_WITHIN_THE_HOLD_MS);
	assert.deepEqual(await scene.events(), before);
});

// An open question is held

test("an open question answered while held is answered with the answer, within the second given, not 1 second", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	const waiting = scene.wait(1);
	await sleep(WHILE_HELD_MS);

	const { answer, elapsedMs } = await timed(
		(async () => {
			scene.answerOnTelegram(1, "B");
			return waiting;
		})(),
	);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.question.state, "answered");
	assert.equal(answer.body.question.answer, "B");
	assert.equal(answer.body.question.where, "telegram");
	assert.ok(elapsedMs < WELL_WITHIN_A_SECOND_MS);
});

// What is done to a portal with Telegram on for AP and no connection,
// before its question is asked.
const WITHOUT_TELEGRAM: ReadonlyArray<
	readonly [string, (scene: QuestionPortal) => void]
> = [
	[
		"the switch off",
		(scene) => {
			scene.connect();
			scene.turnTelegram(false);
		},
	],
	["no connection", () => {}],
];

for (const [what, setUp] of WITHOUT_TELEGRAM) {
	test(`a question asked with ${what} is held, with its session's sign of life, until its answer`, async (context) => {
		const scene = await QuestionPortal.start(context, {
			questionWait: LONG_WAIT,
		});
		setUp(scene);
		await scene.ask(asking);
		const before = await scene.events();
		const waiting = scene.wait(1);
		await sleep(WHILE_HELD_MS);

		await scene.answer(1, { session: 1, answer: "B" });
		const answer = await waiting;

		assert.equal(answer.status, 200);
		assert.equal(answer.body.question.state, "answered");
		assert.equal(answer.body.question.answer, "B");
		// The wait's sign of life, then the answer's and the answer.
		assert.deepEqual(await scene.kindsAfter(before), [
			seenOfSessionOne,
			seenOfSessionOne,
			{ kind: "question-answered", actor: bySessionOne },
		]);
	});
}

test("a held request records one sign of life of the question's session, at the time the request came", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.atMinute(5);
	const before = await scene.events();

	await scene.wait(1);

	const { body } = await scene.portal.get("/projects/AP/events");
	const added = body.events.slice(before.length);
	assert.deepEqual(
		added.map(
			({ kind, actor, at }: { kind: string; actor: object; at: string }) => ({
				kind,
				actor,
				at,
			}),
		),
		[{ ...seenOfSessionOne, at: "2026-12-04T12:05:00Z" }],
	);
});

test("a claim by the question's session while held does not end the hold", async (context) => {
	const scene = await withQuestionAsked(context);

	const { answer, elapsedMs } = await timed(
		(async () => {
			const waiting = scene.wait(1);
			await sleep(WHILE_HELD_MS);
			const claim = await scene.portal.post("/projects/AP/items/AP-1/claim", {
				session: 1,
			});
			assert.equal(claim.status, 200);
			return waiting;
		})(),
	);

	assert.equal(answer.body.question.state, "open");
	assert.ok(
		elapsedMs >= SHORT_WAIT.hold.total("milliseconds") - TIMER_MARGIN_MS,
	);
});

test("a turn off while held does not end the hold: the question stays open", async (context) => {
	const scene = await withQuestionAsked(context);

	const { answer, elapsedMs } = await timed(
		(async () => {
			const waiting = scene.wait(1);
			await sleep(WHILE_HELD_MS);
			scene.turnTelegram(false);
			return waiting;
		})(),
	);

	assert.equal(answer.body.question.state, "open");
	assert.ok(
		elapsedMs >= SHORT_WAIT.hold.total("milliseconds") - TIMER_MARGIN_MS,
	);
});

test("a hold that ends with the question open answers it open, and records nothing more", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const { answer, elapsedMs } = await timed(scene.wait(1));

	assert.equal(answer.status, 200);
	assert.equal(answer.body.question.state, "open");
	assert.ok(
		elapsedMs >= SHORT_WAIT.hold.total("milliseconds") - TIMER_MARGIN_MS,
	);
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

test("two requests for one question are both answered, each with its sign of life", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answers = await Promise.all([scene.wait(1), scene.wait(1)]);

	assert.deepEqual(
		answers.map((answer) => answer.body.question.state),
		["open", "open"],
	);
	assert.deepEqual(await scene.kindsAfter(before), [
		seenOfSessionOne,
		seenOfSessionOne,
	]);
});

test("a caller that hangs up ends the hold at once, and nothing more is recorded", async (context) => {
	const scene = await withQuestionAsked(context, { questionWait: LONG_WAIT });
	const before = await scene.events();
	const hangUp = new AbortController();
	const waiting = scene.wait(1, { signal: hangUp.signal });
	await sleep(WHILE_HELD_MS);

	const { answer, elapsedMs } = await timed(
		(async () => {
			hangUp.abort();
			return waiting;
		})(),
	);

	assert.equal(answer.body.question.state, "open");
	assert.ok(elapsedMs < WELL_WITHIN_THE_HOLD_MS);
	assert.deepEqual(await scene.kindsAfter(before), [seenOfSessionOne]);
});

// A session that waits stays alive

const THREE_MINUTES: PortalTiming = {
	silenceLimit: Temporal.Duration.from({ minutes: 3 }),
	questionWait: {
		hold: Temporal.Duration.from({ milliseconds: 50 }),
		second: Temporal.Duration.from({ milliseconds: 10 }),
	},
};

test("a session that waits is not found dead, and its question stays open", async (context) => {
	const scene = await withQuestionAsked(context, THREE_MINUTES);
	for (const minute of [0, 2, 4, 6]) {
		scene.atMinute(minute);
		await scene.wait(1);
	}

	scene.atMinute(7);

	const session = await scene.portal.get("/projects/AP/sessions/1");
	const questions = await scene.portal.get("/projects/AP/questions");
	assert.equal(session.body.session.state, "live");
	assert.equal(questions.body.questions[0].state, "open");
});

test("a session that does not wait is found dead at the silence limit, and its question closed", async (context) => {
	const scene = await withQuestionAsked(context, THREE_MINUTES);

	scene.atMinute(3);

	const session = await scene.portal.get("/projects/AP/sessions/1");
	const questions = await scene.portal.get("/projects/AP/questions");
	assert.equal(session.body.session.state, "dead");
	assert.equal(questions.body.questions[0].closedBecause, "found-dead");
});

// The lengths of the hold

test("the hold is two thirds of the silence limit, and the second is 1 second", () => {
	const wait = questionWaitFor(Temporal.Duration.from({ minutes: 30 }));

	assert.equal(wait.hold.total("minutes"), 20);
	assert.equal(wait.second.total("seconds"), 1);
});

test("a silence limit of 3 minutes gives a hold of 2 minutes", () => {
	const wait = questionWaitFor(Temporal.Duration.from({ minutes: 3 }));

	assert.equal(wait.hold.total("minutes"), 2);
});

// The door's log

test("a wait is logged at the door as every write, with the question's session", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.portal.forgetLoggedLines();

	await scene.wait(1);

	assert.deepEqual(scene.portal.loggedLines(), [
		"12:00:00 POST /api/projects/AP/questions/1/wait 200 session 1, 0 ms",
	]);
});
