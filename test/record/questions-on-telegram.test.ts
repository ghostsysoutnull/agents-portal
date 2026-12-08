import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { QuestionDoesNotFitError } from "../../src/record/question-does-not-fit-error.ts";
import { UnknownQuestionError } from "../../src/record/unknown-question-error.ts";

const noon = Temporal.Instant.from("2026-12-06T12:00:00Z");
const api: Actor = { kind: "api" };

// The project AP with its session 1, Telegram on, and question 1 asked by
// session 1. Every event is at noon.
function recordWithQuestionAsked(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	record.questions.ask({
		project: "AP",
		session: 1,
		text: "Which?",
		options: [],
	});
	return record;
}

function answerOnTelegram(
	record: PortalRecord,
	question: number,
	answer: string,
) {
	return record.questions.answerOnTelegram({ project: "AP", question, answer });
}

type Refusal = {
	readonly error: abstract new (...args: never[]) => Error;
	readonly message: string;
};

function assertRefusedWithNothingAdded(
	record: PortalRecord,
	call: () => unknown,
	{ error: errorClass, message }: Refusal,
): void {
	const eventsBefore = record.log.getAllEvents().length;
	assert.throws(call, (error: Error) => {
		assert.ok(error instanceof errorClass, `${error.name}: ${error.message}`);
		assert.equal(error.message, message);
		return true;
	});
	assert.equal(record.log.getAllEvents().length, eventsBefore);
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
	test(`an answer on Telegram that does not fit is refused with the terminal's line: ${line}`, () => {
		const record = recordWithQuestionAsked();

		assertRefusedWithNothingAdded(
			record,
			() => answerOnTelegram(record, 1, given),
			{ error: QuestionDoesNotFitError, message: line },
		);
	});
}

test("an answer on Telegram of 2,000 characters is recorded", () => {
	const record = recordWithQuestionAsked();

	const outcome = answerOnTelegram(record, 1, "b".repeat(2000));

	assert.equal(outcome.recorded, true);
});

test("an answer on Telegram to a question the project does not have is refused, and nothing is added", () => {
	const record = recordWithQuestionAsked();

	assertRefusedWithNothingAdded(
		record,
		() => answerOnTelegram(record, 7, "A"),
		{
			error: UnknownQuestionError,
			message:
				"Project AP has no question 7: the questions are listed at /api/projects/AP/questions.",
		},
	);
});

test("an answer on Telegram to a question answered at the terminal records nothing, and holds the first", () => {
	const record = recordWithQuestionAsked();
	record.questions.answerAtTerminal({
		project: "AP",
		session: 1,
		question: 1,
		answer: "B",
	});
	const eventsBefore = record.log.getAllEvents().length;

	const outcome = answerOnTelegram(record, 1, "A");

	assert.equal(outcome.recorded, false);
	assert.equal(outcome.question.answer, "B");
	assert.equal(outcome.question.where, "terminal");
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});

test("an answer on Telegram with the switch off is recorded: the record does not hold it back", () => {
	const record = recordWithQuestionAsked();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	const outcome = answerOnTelegram(record, 1, "A");

	assert.equal(outcome.recorded, true);
	assert.equal(outcome.question.state, "answered");
	assert.equal(outcome.question.where, "telegram");
});

test("an answer on Telegram to a question that was closed records nothing, and says why", () => {
	const record = recordWithQuestionAsked();
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});
	const eventsBefore = record.log.getAllEvents().length;

	const outcome = answerOnTelegram(record, 1, "A");

	assert.equal(outcome.recorded, false);
	assert.equal(outcome.question.closedBecause, "handed-off");
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});
