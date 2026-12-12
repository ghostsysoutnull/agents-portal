import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { MessageDoesNotFitError } from "../../src/record/message-does-not-fit-error.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";

const noon = Temporal.Instant.from("2026-12-12T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = {
	readonly record: PortalRecord;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP with the tasks AP-1 and AP-2 and the sessions 1 and 2, and
// the project XY with its session 1. Telegram is off for both, as a project
// starts. Every event is at noon until the clock is moved.
function recordWithTwoProjects(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const title of ["The first task", "The second task"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return {
		record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

type Telling = {
	readonly project?: string;
	readonly session?: number;
	readonly text?: string;
};

function tell(
	record: PortalRecord,
	{ project = "AP", session = 1, text = "The page is ready." }: Telling,
) {
	return record.messages.tell({ project, session, text });
}

type RecordedMessage = ReturnType<PortalRecord["messages"]["tell"]>;

function shown({ toldAt, ...rest }: RecordedMessage) {
	return { ...rest, toldAt: toldAt.toString() };
}

function shownMessages(record: PortalRecord, project = "AP") {
	return record.messages.getAll(project).map(shown);
}

function messageEvents(record: PortalRecord, project = "AP") {
	return record.log
		.getEvents(project)
		.filter((event) => event.kind === "message-sent")
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

type Refusal = {
	readonly error: abstract new (...args: never[]) => Error;
	readonly message?: string;
};

// Asserts that the call is refused with the error and its line, and that it
// adds no event in any project.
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

// Telling

test("a message told is recorded with every detail", () => {
	const { record } = recordWithTwoProjects();
	record.claims.begin({ item: "AP-2", session: 1 });

	const outcome = tell(record, { text: "The page is ready to look at." });

	const expected = {
		number: 1,
		session: 1,
		item: "AP-2",
		text: "The page is ready to look at.",
		toldAt: noon.toString(),
	};
	assert.deepEqual(shown(outcome), expected);
	assert.deepEqual(shownMessages(record), [expected]);
	assert.deepEqual(messageEvents(record), [
		{
			kind: "message-sent",
			actor: { kind: "session", session: 1 },
			details: {
				message: 1,
				item: "AP-2",
				text: "The page is ready to look at.",
			},
		},
	]);
});

test("a message of a session that holds no work item has no item", () => {
	const { record } = recordWithTwoProjects();

	const outcome = tell(record, {});

	assert.equal("item" in outcome, false);
	assert.deepEqual(messageEvents(record)[0]?.details, {
		message: 1,
		text: "The page is ready.",
	});
});

test("the work item is the one held at the moment it tells, not one claimed later", () => {
	const { record } = recordWithTwoProjects();
	record.claims.begin({ item: "AP-1", session: 1 });
	tell(record, {});
	record.claims.begin({ item: "AP-2", session: 1 });

	assert.equal(record.messages.getAll("AP")[0]?.item, "AP-1");
});

test("a message is recorded with the switch on as with it off", () => {
	const { record } = recordWithTwoProjects();
	tell(record, { text: "With the switch off." });
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	tell(record, { text: "With the switch on." });

	assert.deepEqual(
		record.messages.getAll("AP").map(({ number, text }) => ({ number, text })),
		[
			{ number: 1, text: "With the switch off." },
			{ number: 2, text: "With the switch on." },
		],
	);
});

test("each message has the time it was told at", () => {
	const { record, atMinute } = recordWithTwoProjects();
	tell(record, {});
	atMinute(7);
	tell(record, {});

	assert.deepEqual(
		shownMessages(record).map(({ toldAt }) => toldAt),
		[noon.toString(), noon.add({ minutes: 7 }).toString()],
	);
});

// Numbers

test("messages are numbered 1, 2, 3 within a project, across its sessions", () => {
	const { record } = recordWithTwoProjects();

	const numbers = [
		tell(record, { session: 1 }),
		tell(record, { session: 2 }),
		tell(record, { session: 1 }),
	].map(({ number }) => number);

	assert.deepEqual(numbers, [1, 2, 3]);
	assert.deepEqual(
		record.messages
			.getAll("AP")
			.map(({ number, session }) => [number, session]),
		[
			[1, 1],
			[2, 2],
			[3, 1],
		],
	);
});

test("another project numbers its own messages from 1", () => {
	const { record } = recordWithTwoProjects();
	tell(record, {});
	tell(record, {});

	const outcome = tell(record, { project: "XY" });

	assert.equal(outcome.number, 1);
	assert.equal(record.messages.getAll("XY").length, 1);
	assert.equal(record.messages.getAll("AP").length, 2);
});

test("messages and questions are numbered apart", () => {
	const { record } = recordWithTwoProjects();
	record.questions.ask({
		project: "AP",
		session: 1,
		text: "Which?",
		options: [],
	});
	record.questions.ask({
		project: "AP",
		session: 2,
		text: "Which?",
		options: [],
	});

	const message = tell(record, {});
	const question = record.questions.ask({
		project: "AP",
		session: 2,
		text: "Which?",
		options: [],
	});

	assert.equal(message.number, 1);
	assert.equal(question.number, 3);
});

test("a project with no message has an empty list", () => {
	const { record } = recordWithTwoProjects();

	assert.deepEqual(record.messages.getAll("AP"), []);
});

test("the messages of a project that is not known are refused", () => {
	const { record } = recordWithTwoProjects();

	assert.throws(() => record.messages.getAll("ZZ"), UnknownProjectError);
});

// The text's fit

test("a text at the limit of 500 characters is recorded", () => {
	const { record } = recordWithTwoProjects();
	const text = "a".repeat(500);

	assert.equal(tell(record, { text }).text, text);
});

test("a text of 501 characters is refused with its line", () => {
	const { record } = recordWithTwoProjects();

	assertRefusedWithNothingAdded(
		record,
		() => tell(record, { text: "a".repeat(501) }),
		{
			error: MessageDoesNotFitError,
			message:
				"The message's text is 501 characters long and the limit is 500: shorten it.",
		},
	);
});

test("a character is a UTF-16 code unit: 250 emoji fit and 251 do not", () => {
	const { record } = recordWithTwoProjects();

	assert.equal(tell(record, { text: "💬".repeat(250) }).number, 1);
	assertRefusedWithNothingAdded(
		record,
		() => tell(record, { text: "💬".repeat(251) }),
		{
			error: MessageDoesNotFitError,
			message:
				"The message's text is 502 characters long and the limit is 500: shorten it.",
		},
	);
});

for (const [name, text] of [
	["an empty text", ""],
	["a text of spaces", "   "],
	["a text of line breaks and a tab", "\n\r\n\t"],
] as const) {
	test(`${name} is refused with its line`, () => {
		const { record } = recordWithTwoProjects();

		assertRefusedWithNothingAdded(record, () => tell(record, { text }), {
			error: MessageDoesNotFitError,
			message: "The message's text is empty: write the message.",
		});
	});
}

test("a text is kept as given, with its line breaks and the spaces at its edges", () => {
	const { record } = recordWithTwoProjects();
	const text = "  The tests failed.\nI am on it.  ";

	tell(record, { text });

	assert.equal(record.messages.getAll("AP")[0]?.text, text);
	assert.equal(messageEvents(record)[0]?.details.text, text);
});

// Who may tell

test("a project that is not known is refused", () => {
	const { record } = recordWithTwoProjects();

	assertRefusedWithNothingAdded(record, () => tell(record, { project: "ZZ" }), {
		error: UnknownProjectError,
	});
});

test("a session the project does not have is refused", () => {
	const { record } = recordWithTwoProjects();

	assertRefusedWithNothingAdded(record, () => tell(record, { session: 9 }), {
		error: UnknownSessionError,
	});
});

test("a session that handed off is refused, before its text is judged", () => {
	const { record } = recordWithTwoProjects();
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	assertRefusedWithNothingAdded(record, () => tell(record, { text: "" }), {
		error: SessionEndedError,
	});
});

// What a message leaves as it is

test("a message closes no question: the session's open question stays open", () => {
	const { record } = recordWithTwoProjects();
	record.questions.ask({
		project: "AP",
		session: 1,
		text: "Which?",
		options: ["A", "B"],
	});

	tell(record, {});

	assert.equal(record.questions.get("AP", 1).state, "open");
});

test("a message is not in its work item's history", () => {
	const { record } = recordWithTwoProjects();
	record.claims.begin({ item: "AP-1", session: 1 });
	const historyBefore = record.workItems.getHistory("AP-1");

	tell(record, {});

	assert.deepEqual(record.workItems.getHistory("AP-1"), historyBefore);
});
