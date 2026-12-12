import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, EventBody } from "../../src/record/event.ts";
import { QuestionDoesNotFitError } from "../../src/record/question-does-not-fit-error.ts";
import { QuestionOfAnotherSessionError } from "../../src/record/question-of-another-session-error.ts";
import type { Question } from "../../src/record/questions.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownQuestionError } from "../../src/record/unknown-question-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";

const noon = Temporal.Instant.from("2026-12-06T12:00:00Z");
const api: Actor = { kind: "api" };
const ONE_NANOSECOND = Temporal.Duration.from({ nanoseconds: 1 });

type Setup = {
	readonly record: PortalRecord;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	readonly atTime: (time: Temporal.Instant) => void;
};

// The project AP with the tasks AP-1 and AP-2 and the sessions 1 and 2, and
// the project XY with the task XY-1 and its session 1. Telegram is on for
// both. Every event is at noon until the clock is moved.
function recordWithQuestionsOn(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const [project, title] of [
		["AP", "The first task"],
		["AP", "The second task"],
		["XY", "A task of XY"],
	] as const) {
		record.workItems.create(
			{ project, kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	record.telegramSwitch.turn({ project: "XY", on: true }, api);
	return {
		record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		atTime: (time) => {
			now = time;
		},
	};
}

type Asking = {
	readonly project?: string;
	readonly session?: number;
	readonly text?: string;
	readonly options?: readonly string[];
};

function ask(
	record: PortalRecord,
	{ project = "AP", session = 1, text = "Which?", options = [] }: Asking,
) {
	return record.questions.ask({ project, session, text, options });
}

function handoffOf(session: number) {
	return {
		project: "AP",
		session,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

type Answering = {
	readonly given?: string;
	readonly session?: number;
};

// An answer at the terminal to a question of AP.
function answer(
	record: PortalRecord,
	question: number,
	{ given = "B", session = 1 }: Answering = {},
) {
	return record.questions.answerAtTerminal({
		project: "AP",
		session,
		question,
		answer: given,
	});
}

// A question with its times as text, which assert.deepEqual compares.
function shown(question: Question): object {
	const { askedAt, answeredAt, closedAt, ...rest } = question;
	return {
		...rest,
		askedAt: askedAt.toString(),
		...(answeredAt === undefined ? {} : { answeredAt: answeredAt.toString() }),
		...(closedAt === undefined ? {} : { closedAt: closedAt.toString() }),
	};
}

function shownQuestion(record: PortalRecord, number: number, project = "AP") {
	return shown(record.questions.get(project, number));
}

function stateOf(record: PortalRecord, number: number, project = "AP") {
	const { state, closedBecause } = record.questions.get(project, number);
	return closedBecause === undefined ? state : `${state} ${closedBecause}`;
}

function questionEvents(record: PortalRecord, project = "AP") {
	return record.log
		.getEvents(project)
		.filter(
			(event) =>
				event.kind === "question-asked" || event.kind === "question-answered",
		)
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

function addOf(record: PortalRecord, session: number, body: EventBody): void {
	record.log.add({
		project: "AP",
		actor: { kind: "session", session },
		...body,
	} as Parameters<PortalRecord["log"]["add"]>[0]);
}

// Asserts that the call is refused with the error and its line, and that it
// adds no event in any project.
type Refusal = {
	readonly error: abstract new (...args: never[]) => Error;
	readonly message?: string;
};

function assertRefusedWithNothingAdded(
	record: PortalRecord,
	call: () => unknown,
	{ error: errorClass, message }: Refusal,
): void {
	const eventsBefore = record.log.getAllEvents().length;
	assert.throws(call, (error: Error) => {
		assert.ok(error instanceof errorClass, `${error.name}: ${error.message}`);
		if (message !== undefined) {
			assert.equal(error.message, message);
		}
		return true;
	});
	assert.equal(record.log.getAllEvents().length, eventsBefore);
}

// Asking

test("a question asked is recorded, open, with every detail", () => {
	const { record } = recordWithQuestionsOn();
	record.claims.begin({ item: "AP-2", session: 1 });

	const outcome = ask(record, {
		text: "Which of the two do I build first?",
		options: ["A", "B"],
	});

	const expected = {
		number: 1,
		session: 1,
		item: "AP-2",
		text: "Which of the two do I build first?",
		options: ["A", "B"],
		askedAt: noon.toString(),
		state: "open",
	};
	assert.deepEqual(shown(outcome), expected);
	assert.deepEqual(shownQuestion(record, 1), expected);
	assert.deepEqual(questionEvents(record), [
		{
			kind: "question-asked",
			actor: { kind: "session", session: 1 },
			details: {
				question: 1,
				item: "AP-2",
				text: "Which of the two do I build first?",
				options: ["A", "B"],
			},
		},
	]);
});

test("a question of a session that holds no work item has no item, and no options gives an empty list", () => {
	const { record } = recordWithQuestionsOn();
	record.claims.begin({ item: "AP-1", session: 2 });

	ask(record, { session: 1 });

	const question = record.questions.get("AP", 1);
	assert.equal("item" in question, false);
	assert.deepEqual(question.options, []);
	assert.deepEqual(questionEvents(record)[0]?.details, {
		question: 1,
		text: "Which?",
		options: [],
	});
});

test("the work item is the one held at the moment it asks, not one claimed later", () => {
	const { record } = recordWithQuestionsOn();
	record.claims.begin({ item: "AP-1", session: 1 });
	ask(record, {});
	record.claims.begin({ item: "AP-2", session: 1 });

	assert.equal(record.questions.get("AP", 1).item, "AP-1");
});

test("a question asked with the switch off is recorded and open, as with it on", () => {
	const { record } = recordWithQuestionsOn();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	const eventsBefore = record.log.getAllEvents().length;

	const asked = ask(record, {});

	assert.equal(asked.number, 1);
	assert.equal(stateOf(record, 1), "open");
	assert.equal(record.log.getAllEvents().length, eventsBefore + 1);
});

test("a project that was never switched on records its question", () => {
	const { record } = recordWithQuestionsOn();
	record.projects.create({ key: "NEW", name: "A new project" }, api);
	record.sessions.open({ project: "NEW", agent: "Claude Code" });

	const asked = ask(record, { project: "NEW" });

	assert.equal(asked.number, 1);
	assert.equal(stateOf(record, 1, "NEW"), "open");
});

test("asking again with the switch off closes the question before as asked-again", () => {
	const { record } = recordWithQuestionsOn();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	ask(record, {});

	ask(record, {});

	assert.equal(stateOf(record, 1), "closed asked-again");
	assert.equal(stateOf(record, 2), "open");
});

test("a question asked with the switch off stays open when the switch is turned on", () => {
	const { record } = recordWithQuestionsOn();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	ask(record, {});

	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(stateOf(record, 1), "open");
});

test("a question asked with the switch off stays open through a turn on and a turn off", () => {
	const { record } = recordWithQuestionsOn();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	ask(record, {});
	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(stateOf(record, 1), "open");
});

// Numbers

test("questions are numbered 1, 2, 3 within a project, across its sessions", () => {
	const { record } = recordWithQuestionsOn();

	ask(record, { session: 1, text: "First?" });
	ask(record, { session: 2, text: "Second?" });
	ask(record, { session: 1, text: "Third?" });

	assert.deepEqual(
		record.questions
			.getAll("AP")
			.map(({ number, session, text }) => ({ number, session, text })),
		[
			{ number: 1, session: 1, text: "First?" },
			{ number: 2, session: 2, text: "Second?" },
			{ number: 3, session: 1, text: "Third?" },
		],
	);
});

test("another project numbers its own questions from 1", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });
	ask(record, { session: 2 });

	const asked = ask(record, { project: "XY", session: 1, text: "Of XY?" });

	assert.equal(asked.number, 1);
	assert.deepEqual(
		record.questions.getAll("XY").map(({ number, text }) => ({ number, text })),
		[{ number: 1, text: "Of XY?" }],
	);
	assert.equal(record.questions.getAll("AP").length, 2);
});

test("a project with no question has an empty list", () => {
	const { record } = recordWithQuestionsOn();

	assert.deepEqual(record.questions.getAll("AP"), []);
});

// What a question fits

test("a text at the limit of 10,000 characters is recorded", () => {
	const { record } = recordWithQuestionsOn();

	const asked = ask(record, { text: "a".repeat(10_000) });

	assert.equal(asked.state, "open");
});

test("a text of 10,001 characters is refused with its length, and nothing is added", () => {
	const { record } = recordWithQuestionsOn();

	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { text: "a".repeat(10_001) }),
		{
			error: QuestionDoesNotFitError,
			message:
				"The question's text is 10,001 characters long and the limit is 10,000: shorten it.",
		},
	);
});

test("an empty text, and one of white space alone, are refused, and nothing is added", () => {
	const { record } = recordWithQuestionsOn();

	for (const text of ["", "  \n\t "]) {
		assertRefusedWithNothingAdded(record, () => ask(record, { text }), {
			error: QuestionDoesNotFitError,
			message: "The question's text is empty: write the question.",
		});
	}
});

test("8 options are recorded, and 9 are refused", () => {
	const { record } = recordWithQuestionsOn();
	const nine = ["A", "B", "C", "D", "E", "F", "G", "H", "Z"];

	assert.equal(ask(record, { options: nine.slice(0, 8) }).state, "open");
	assertRefusedWithNothingAdded(record, () => ask(record, { options: nine }), {
		error: QuestionDoesNotFitError,
		message: "A question has at most 8 options, and this one has 9.",
	});
});

test("an option of 10 characters is recorded, and one of 11 is refused", () => {
	const { record } = recordWithQuestionsOn();

	assert.equal(ask(record, { options: ["abcdefghij"] }).state, "open");
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["A", "abcdefghijk"] }),
		{
			error: QuestionDoesNotFitError,
			message:
				'An option is 1 to 10 characters on one line, and "abcdefghijk" is not.',
		},
	);
});

test("an empty option, one of spaces and one with a line break are refused", () => {
	const { record } = recordWithQuestionsOn();

	for (const option of ["", "   ", "A\nB", "A\rB"]) {
		assertRefusedWithNothingAdded(
			record,
			() => ask(record, { options: ["Z", option] }),
			{
				error: QuestionDoesNotFitError,
				message: `An option is 1 to 10 characters on one line, and "${option}" is not.`,
			},
		);
	}
});

test("an option given twice is refused, and the same means the exact text", () => {
	const { record } = recordWithQuestionsOn();

	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["A", "B", "A"] }),
		{
			error: QuestionDoesNotFitError,
			message: 'The option "A" is given twice.',
		},
	);
	assert.equal(ask(record, { options: ["A", "a", "A "] }).state, "open");
});

test("the checks come in their order: the text before the count of options", () => {
	const { record } = recordWithQuestionsOn();
	const nine = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { text: " ", options: nine }),
		{
			error: QuestionDoesNotFitError,
			message: "The question's text is empty: write the question.",
		},
	);
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: [...nine, "", ""] }),
		{
			error: QuestionDoesNotFitError,
			message: "A question has at most 8 options, and this one has 11.",
		},
	);
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["", "", "A"] }),
		{
			error: QuestionDoesNotFitError,
			message: 'An option is 1 to 10 characters on one line, and "" is not.',
		},
	);
});

test("a question that does not fit is refused with the switch off too", () => {
	const { record } = recordWithQuestionsOn();
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assertRefusedWithNothingAdded(record, () => ask(record, { text: "" }), {
		error: QuestionDoesNotFitError,
	});
});

test("a character is a UTF-16 code unit: 5,000 emoji fit and 5,001 do not", () => {
	const { record } = recordWithQuestionsOn();

	assert.equal(ask(record, { text: "😀".repeat(5000) }).state, "open");
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { text: "😀".repeat(5001) }),
		{
			error: QuestionDoesNotFitError,
			message:
				"The question's text is 10,002 characters long and the limit is 10,000: shorten it.",
		},
	);
});

test("an option of 5 emoji fits and one of 6 does not", () => {
	const { record } = recordWithQuestionsOn();

	assert.equal(ask(record, { options: ["😀".repeat(5)] }).state, "open");
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["😀".repeat(6)] }),
		{ error: QuestionDoesNotFitError },
	);
});

test("of several options that do not fit, the first in the order given is quoted", () => {
	const { record } = recordWithQuestionsOn();

	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["abcdefghijk", ""] }),
		{
			error: QuestionDoesNotFitError,
			message:
				'An option is 1 to 10 characters on one line, and "abcdefghijk" is not.',
		},
	);
	assertRefusedWithNothingAdded(
		record,
		() => ask(record, { options: ["B", "A", "A", "B"] }),
		{
			error: QuestionDoesNotFitError,
			message: 'The option "A" is given twice.',
		},
	);
});

test("a session that is not known is refused, and nothing is added", () => {
	const { record } = recordWithQuestionsOn();

	assertRefusedWithNothingAdded(record, () => ask(record, { session: 9 }), {
		error: UnknownSessionError,
	});
});

test("the text and the options are kept as given, spaces and all", () => {
	const { record } = recordWithQuestionsOn();

	ask(record, { text: "  Which one?\n\nA or B.  ", options: [" A", "B "] });

	const { text, options } = record.questions.get("AP", 1);
	assert.equal(text, "  Which one?\n\nA or B.  ");
	assert.deepEqual(options, [" A", "B "]);
});

// Who may ask

test("a session that has ended is refused, and nothing is added", () => {
	const { record } = recordWithQuestionsOn();
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	assertRefusedWithNothingAdded(record, () => ask(record, {}), {
		error: SessionEndedError,
	});
});

test("a project that is not known is refused when asked in and when read", () => {
	const { record } = recordWithQuestionsOn();

	assertRefusedWithNothingAdded(record, () => ask(record, { project: "NO" }), {
		error: UnknownProjectError,
	});
	assert.throws(() => record.questions.getAll("NO"), UnknownProjectError);
	assert.throws(() => record.questions.get("NO", 1), UnknownProjectError);
});

test("a number the project does not have is refused with its line", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { project: "XY", session: 1 });

	assert.throws(
		() => record.questions.get("AP", 1),
		(error: Error) =>
			error instanceof UnknownQuestionError &&
			error.message ===
				"Project AP has no question 1: the questions are listed at /api/projects/AP/questions.",
	);
	assertRefusedWithNothingAdded(record, () => answer(record, 1), {
		error: UnknownQuestionError,
	});
});

// Answering

test("an answer at the terminal is recorded, and the question is answered with its time", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, { options: ["A", "B"] });
	atMinute(3);

	const outcome = answer(record, 1, { given: "B, and quickly." });

	const expected = {
		number: 1,
		session: 1,
		text: "Which?",
		options: ["A", "B"],
		askedAt: noon.toString(),
		state: "answered",
		answer: "B, and quickly.",
		where: "terminal",
		answeredAt: noon.add({ minutes: 3 }).toString(),
	};
	assert.equal(outcome.recorded, true);
	assert.deepEqual(shown(outcome.question), expected);
	assert.deepEqual(shownQuestion(record, 1), expected);
	assert.deepEqual(questionEvents(record)[1], {
		kind: "question-answered",
		actor: { kind: "session", session: 1 },
		details: { question: 1, answer: "B, and quickly.", where: "terminal" },
	});
});

test("an answer on Telegram is recorded with where telegram", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});

	record.questions.answerOnTelegram({
		project: "AP",
		question: 1,
		answer: "A",
	});

	assert.equal(record.questions.get("AP", 1).where, "telegram");
});

test("a second answer records nothing, and the question keeps the first", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	record.questions.answerOnTelegram({
		project: "AP",
		question: 1,
		answer: "A",
	});
	const eventsBefore = record.log.getAllEvents().length;
	atMinute(1);

	const outcome = answer(record, 1, { given: "B" });

	assert.equal(outcome.recorded, false);
	assert.equal(outcome.question.answer, "A");
	assert.equal(outcome.question.where, "telegram");
	assert.equal(record.log.getAllEvents().length, eventsBefore);

	const again = answer(record, 1, { given: "A" });
	assert.equal(again.recorded, false);
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});

test("an empty answer, and one of white space alone, are refused", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});

	for (const given of ["", " \n "]) {
		assertRefusedWithNothingAdded(record, () => answer(record, 1, { given }), {
			error: QuestionDoesNotFitError,
			message: "The answer is empty: write the answer the human gave.",
		});
	}
});

test("an answer of 2,000 characters is recorded, and one of 2,001 is refused", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });
	ask(record, { session: 2 });

	assertRefusedWithNothingAdded(
		record,
		() => answer(record, 1, { given: "b".repeat(2001) }),
		{
			error: QuestionDoesNotFitError,
			message:
				"The answer is 2,001 characters long and the limit is 2,000: shorten it.",
		},
	);
	assert.equal(
		answer(record, 2, { given: "b".repeat(2000), session: 2 }).recorded,
		true,
	);
});

test("an answer is kept as given, spaces and all", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});

	answer(record, 1, { given: "  B\n" });

	assert.equal(record.questions.get("AP", 1).answer, "  B\n");
});

test("another session's answer is refused with its line, and nothing is added", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });

	assertRefusedWithNothingAdded(
		record,
		() => answer(record, 1, { session: 2 }),
		{
			error: QuestionOfAnotherSessionError,
			message:
				"Question 1 was asked by session 1: only session 1 gives its answer.",
		},
	);
	assert.equal(stateOf(record, 1), "open");
});

test("an answer that does not fit is refused before a question that is not open is answered", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});
	answer(record, 1, { given: "A" });

	assertRefusedWithNothingAdded(
		record,
		() => answer(record, 1, { given: "" }),
		{ error: QuestionDoesNotFitError },
	);
});

test("an answer at the terminal after a turn off is recorded", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	const outcome = answer(record, 1);

	assert.equal(outcome.recorded, true);
	assert.equal(outcome.question.state, "answered");
	assert.equal(outcome.question.where, "terminal");
});

test("another session's empty answer is refused for the session, not for the answer", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });

	assertRefusedWithNothingAdded(
		record,
		() => answer(record, 1, { given: "", session: 2 }),
		{ error: QuestionOfAnotherSessionError },
	);
});

test("an answer on Telegram has the API as its actor, and is no sign of life of the session", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(25);

	record.questions.answerOnTelegram({
		project: "AP",
		question: 1,
		answer: "A",
	});

	assert.deepEqual(questionEvents(record)[1], {
		kind: "question-answered",
		actor: api,
		details: { question: 1, answer: "A", where: "telegram" },
	});
	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		noon.toString(),
	);
	atMinute(30);
	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

// When a question is closed

test("the session's next question closes the one before as asked-again", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(2);

	ask(record, {});

	const first = record.questions.get("AP", 1);
	assert.equal(first.state, "closed");
	assert.equal(first.closedBecause, "asked-again");
	assert.equal(first.closedAt?.toString(), noon.add({ minutes: 2 }).toString());
	assert.equal(stateOf(record, 2), "open");
});

test("another session's question leaves it open", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });

	ask(record, { session: 2 });

	assert.equal(stateOf(record, 1), "open");
	assert.equal(stateOf(record, 2), "open");
});

test("its session's handoff closes it as handed-off", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(4);

	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	assert.equal(stateOf(record, 1), "closed handed-off");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 4 }).toString(),
	);
});

test("a turn off closes no question, of the project or of another", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, { session: 1 });
	ask(record, { session: 2 });
	ask(record, { project: "XY", session: 1 });
	atMinute(5);

	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	for (const number of [1, 2]) {
		assert.equal(stateOf(record, number), "open");
		assert.equal(record.questions.get("AP", number).closedAt, undefined);
	}
	assert.equal(stateOf(record, 1, "XY"), "open");
});

test("a turn off by the session itself leaves its question open", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});

	record.telegramSwitch.turn(
		{ project: "AP", on: false },
		{ kind: "session", session: 1 },
	);

	assert.equal(stateOf(record, 1), "open");
});

test("a question open through a turn off and a turn on is closed by what its session does next, at that time", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(1);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	atMinute(2);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	atMinute(3);

	ask(record, {});

	assert.equal(stateOf(record, 1), "closed asked-again");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 3 }).toString(),
	);
});

test("a claim, a finish, a finding, a note and a defect filed by the session leave it open", () => {
	const doings: ReadonlyArray<
		readonly [string, (record: PortalRecord) => void]
	> = [
		["a claim", (record) => record.claims.begin({ item: "AP-2", session: 1 })],
		[
			"a finish",
			(record) => record.claims.finish({ item: "AP-1", session: 1 }),
		],
		[
			"a finding",
			(record) =>
				record.findings.record(
					{
						item: "AP-1",
						foundBy: "reviewer",
						text: "A fault.",
						countsAgainst: "main",
					},
					{ kind: "session", session: 1 },
				),
		],
		[
			"a note",
			(record) =>
				record.notes.add(
					{ item: "AP-2", text: "A note." },
					{ kind: "session", session: 1 },
				),
		],
		[
			"a defect filed",
			(record) =>
				record.workItems.create(
					{
						project: "AP",
						kind: "defect",
						title: "Something goes wrong",
						description: "",
					},
					{ kind: "session", session: 1 },
				),
		],
	];
	for (const [doing, doIt] of doings) {
		const { record, atMinute } = recordWithQuestionsOn();
		record.claims.begin({ item: "AP-1", session: 1 });
		ask(record, {});
		atMinute(6);

		doIt(record);

		const last = record.questions.getAll("AP").at(-1);
		assert.equal(last?.state, "open", doing);
		assert.equal(last?.closedBecause, undefined, doing);
	}
});

// What a session does while it waits, since AP-133

function claimAndFindingOf(record: PortalRecord): void {
	record.claims.begin({ item: "AP-1", session: 1 });
	record.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			text: "A fault.",
			countsAgainst: "main",
		},
		{ kind: "session", session: 1 },
	);
}

test("after its session's claim and finding, an answer at the terminal is recorded", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, { options: ["A", "B"] });
	atMinute(3);
	claimAndFindingOf(record);
	atMinute(5);

	const outcome = answer(record, 1, { given: "A" });

	assert.equal(outcome.recorded, true);
	assert.equal(stateOf(record, 1), "answered");
	assert.equal(record.questions.get("AP", 1).answer, "A");
});

test("after its session's claim and finding, an answer on Telegram is recorded", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, { options: ["A", "B"] });
	atMinute(3);
	claimAndFindingOf(record);
	atMinute(5);

	const outcome = record.questions.answerOnTelegram({
		project: "AP",
		question: 1,
		answer: "B",
	});

	assert.equal(outcome.recorded, true);
	assert.equal(stateOf(record, 1), "answered");
	assert.equal(record.questions.get("AP", 1).where, "telegram");
});

test("after its session's claim, the next question closes it as asked-again", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(2);
	record.claims.begin({ item: "AP-1", session: 1 });
	atMinute(4);

	ask(record, {});

	assert.equal(stateOf(record, 1), "closed asked-again");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 4 }).toString(),
	);
});

test("after its session's claim, a handoff closes it as handed-off", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(2);
	record.claims.begin({ item: "AP-1", session: 1 });
	atMinute(4);

	record.handoffs.record(handoffOf(1));

	assert.equal(stateOf(record, 1), "closed handed-off");
});

test("after its session's claim, it is found dead the silence limit after the claim", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(10);
	record.claims.begin({ item: "AP-1", session: 1 });

	atMinute(39);
	assert.equal(stateOf(record, 1), "open");

	atMinute(41);
	assert.equal(stateOf(record, 1), "closed found-dead");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 40 }).toString(),
	);
});

// Every kind of event but the three that close a question or answer it.
// Typed by the list of kinds, so that a kind added later fails the type check
// until it is added here.
type KindThatLeavesOpen = Exclude<
	EventBody["kind"],
	"question-asked" | "question-answered" | "handoff-recorded"
>;

type DetailsOf<Kind extends EventBody["kind"]> = Extract<
	EventBody,
	{ kind: Kind }
>["details"];

const MADE_AT = noon.toString();
const COMMIT = "a".repeat(40);

const DETAILS_OF_EVERY_KIND_THAT_LEAVES_OPEN: {
	readonly [Kind in KindThatLeavesOpen]: DetailsOf<Kind>;
} = {
	"project-created": { name: "Agents Portal" },
	"session-started": { agent: "Claude Code" },
	"session-seen": {},
	"handoff-started": {},
	"item-created": {
		item: "AP-3",
		kind: "task",
		title: "A third task",
		description: "",
	},
	"item-claimed": { item: "AP-1" },
	"session-named": { name: "session names" },
	"item-released": { item: "AP-1" },
	"item-finished": { item: "AP-1" },
	"item-edited": { item: "AP-1", title: "The first task, renamed" },
	"slice-created": { slice: 1, title: "A slice", description: "" },
	"slice-edited": { slice: 1, title: "A slice, renamed" },
	"slices-ordered": { slices: [1] },
	"item-placed": { item: "AP-1", slice: 1 },
	"slice-archived": { slice: 1 },
	"slice-restored": { slice: 1 },
	"epic-created": { epic: 1, title: "An epic", description: "" },
	"epic-edited": { epic: 1, title: "An epic, renamed" },
	"item-placed-in-epic": { item: "AP-1", epic: 1 },
	"epic-archived": { epic: 1 },
	"epic-restored": { epic: 1 },
	"cause-recorded": { item: "AP-1", cause: "AP-2" },
	"item-archived": { item: "AP-2" },
	"item-restored": { item: "AP-2" },
	"note-added": { item: "AP-1", text: "A note." },
	"order-set": { items: ["AP-2", "AP-1"] },
	"finding-recorded": {
		item: "AP-1",
		foundBy: "reviewer",
		text: "A fault.",
		countsAgainst: "main",
	},
	"finding-rejected": { item: "AP-1", number: 1 },
	"finding-withdrawn": { item: "AP-1", number: 1 },
	"model-request-reported": {
		madeAt: MADE_AT,
		model: "claude-opus-5-5",
		inputTokens: 1,
		outputTokens: 1,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd: 0.01,
		durationMs: 100,
	},
	"tool-run-reported": {
		madeAt: MADE_AT,
		tool: "Bash",
		durationMs: 100,
		inputBytes: 1,
		resultBytes: 1,
	},
	"sub-agent-finished": {
		madeAt: MADE_AT,
		subAgentId: "a1",
		subAgentType: "developer",
		model: "claude-sonnet-5-5",
	},
	"prompt-reported": { madeAt: MADE_AT, from: "human" },
	"context-reported": { share: 91 },
	"tool-call-measured": { tool: "ask", inputBytes: 10, resultBytes: 20 },
	"commit-recorded": {
		commit: COMMIT,
		parents: [],
		message: "AP-1: a commit",
		author: "A developer",
		at: MADE_AT,
		names: ["AP-1"],
	},
	"branch-moved": { name: "main", tip: COMMIT },
	"push-recorded": { commits: [COMMIT], branches: [{ name: "main" }] },
	"remote-recorded": { remote: "origin" },
	"telegram-switched": { on: true },
	"retrospective-started": { retrospective: 1, item: "AP-3" },
	"kind-created": { kind: 1, name: "A kind", belongs: "The developer" },
	"findings-sorted": { findings: [{ item: "AP-1", number: 1, kind: 1 }] },
	"suggestion-made": {
		suggestion: 1,
		retrospective: 1,
		kind: 1,
		text: "A suggestion.",
	},
	"suggestion-state-set": {
		suggestion: 1,
		state: "withdrawn",
		why: "It did not help.",
	},
	"message-sent": { message: 1, item: "AP-1", text: "The page is ready." },
	"clone-located": { folder: "/home/me/agents-portal" },
	"worktree-made": {
		name: "ui",
		branch: "ui",
		folder: "/home/me/agents-portal-ui",
		head: "abcdef1",
		steps: "ran",
	},
	"worktree-brought-up-to-date": {
		name: "ui",
		branch: "ui",
		from: "abcdef1",
		to: "1234567",
		steps: "none",
	},
	"worktree-removed": { name: "ui", branch: "ui", head: "1234567" },
};

test("every other kind of event of its session leaves it open", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(1);

	for (const [kind, details] of Object.entries(
		DETAILS_OF_EVERY_KIND_THAT_LEAVES_OPEN,
	)) {
		addOf(record, 1, { kind, details } as EventBody);
		assert.equal(stateOf(record, 1), "open", kind);
	}
});

test("another session's doings, and an API caller's, leave it open", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, { session: 1 });

	record.claims.begin({ item: "AP-1", session: 2 });
	record.notes.add({ item: "AP-2", text: "A note." }, api);
	record.signsOfLife.record({ project: "AP", session: 1 });

	assert.equal(stateOf(record, 1), "open");
});

test("an answer to a question that was closed records nothing, and says why it was closed", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});
	ask(record, {});
	const eventsBefore = record.log.getAllEvents().length;

	const outcome = answer(record, 1);

	assert.equal(outcome.recorded, false);
	assert.equal(outcome.question.state, "closed");
	assert.equal(outcome.question.closedBecause, "asked-again");
	assert.equal("answer" in outcome.question, false);
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});

test("an answered question is not closed by what the session does after", () => {
	const { record } = recordWithQuestionsOn();
	ask(record, {});
	answer(record, 1);

	record.claims.begin({ item: "AP-1", session: 1 });
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	const question = record.questions.get("AP", 1);
	assert.equal(question.state, "answered");
	assert.equal("closedBecause" in question, false);
	assert.equal("closedAt" in question, false);
});

// Found dead

test("a session silent for the limit less one nanosecond leaves it open", () => {
	const { record, atTime } = recordWithQuestionsOn();
	ask(record, {});

	atTime(noon.add({ minutes: 30 }).subtract(ONE_NANOSECOND));

	assert.equal(stateOf(record, 1), "open");
});

test("a session silent for the limit is found dead, and the question is closed at that time", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	atMinute(1);
	ask(record, {});

	atMinute(41);

	assert.equal(stateOf(record, 1), "closed found-dead");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 31 }).toString(),
	);
});

test("the dead time counts from the last sign of life after the question", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(20);
	record.signsOfLife.record({ project: "AP", session: 1 });

	atMinute(49);
	assert.equal(stateOf(record, 1), "open");

	atMinute(50);
	assert.equal(stateOf(record, 1), "closed found-dead");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 50 }).toString(),
	);
});

test("a death and an event of the session at one moment: the death comes first", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(30);

	record.claims.begin({ item: "AP-1", session: 1 });

	assert.equal(stateOf(record, 1), "closed found-dead");
});

test("a session that comes back leaves its question closed, and its answer records nothing", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(45);
	record.signsOfLife.record({ project: "AP", session: 1 });
	const eventsBefore = record.log.getAllEvents().length;

	const outcome = answer(record, 1);

	assert.equal(outcome.recorded, false);
	assert.equal(outcome.question.closedBecause, "found-dead");
	assert.equal(
		outcome.question.closedAt?.toString(),
		noon.add({ minutes: 30 }).toString(),
	);
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});

test("an earlier reason wins over a later one", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(1);
	ask(record, {});
	atMinute(2);
	record.handoffs.record(handoffOf(1));

	assert.equal(stateOf(record, 1), "closed asked-again");
	assert.equal(stateOf(record, 2), "closed handed-off");
});

test("a turn off before a handoff is no reason: the handoff closes the question, at its time", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	ask(record, {});
	atMinute(1);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	atMinute(2);

	record.handoffs.record(handoffOf(1));

	assert.equal(stateOf(record, 1), "closed handed-off");
	assert.equal(
		record.questions.get("AP", 1).closedAt?.toString(),
		noon.add({ minutes: 2 }).toString(),
	);
});

// What other readers make of it

test("a question is not in its work item's history", () => {
	const { record } = recordWithQuestionsOn();
	record.claims.begin({ item: "AP-1", session: 1 });
	const historyBefore = record.workItems.getHistory("AP-1");

	ask(record, {});
	answer(record, 1);

	assert.deepEqual(record.workItems.getHistory("AP-1"), historyBefore);
});

test("asking and answering are signs of life of the session", () => {
	const { record, atMinute } = recordWithQuestionsOn();
	atMinute(10);
	ask(record, {});
	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		noon.add({ minutes: 10 }).toString(),
	);

	atMinute(12);
	answer(record, 1);
	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		noon.add({ minutes: 12 }).toString(),
	);
});
