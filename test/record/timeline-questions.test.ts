import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { TimelineSession } from "../../src/record/timeline.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";

type Setup = PortalRecord & {
	// Moves the clock to so many seconds after noon.
	readonly atSecond: (seconds: number) => void;
};

// The project AP has the sessions 1 and 2, opened at noon.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const claudeCodeSessionId of [FIRST, SECOND]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		...record,
		atSecond: (seconds) => {
			now = noon.add({ seconds });
		},
	};
}

function ask(record: Setup, session: number, text = "Shall I go on?") {
	return record.questions.ask({ project: "AP", session, text, options: [] });
}

function answer(record: Setup, session: number, question: number) {
	record.questions.answerAtTerminal({
		project: "AP",
		session,
		question,
		answer: "Yes",
	});
}

function laneOf(record: Setup, session = 1, minutes = 2): TimelineSession {
	const lane = record.timeline
		.getOf("AP", minutes)
		.sessions.find((one) => one.session === session);
	assert.ok(lane, `session ${session} has a lane`);
	return lane;
}

function numbersOf(lane: TimelineSession): number[] {
	return lane.questions.map(({ number }) => number);
}

test("a session that asked nothing has no question", () => {
	const record = recordWithSessions();
	record.atSecond(30);

	assert.deepEqual(laneOf(record).questions, []);
});

test("a question that waits is in its session's lane, and in no other", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1, "Shall I go on?");
	record.atSecond(30);

	const [question] = laneOf(record, 1).questions;

	assert.equal(question?.number, 1);
	assert.equal(question?.state, "open");
	assert.equal(question?.text, "Shall I go on?");
	assert.equal(question?.askedAt.toString(), "2026-12-04T12:00:20Z");
	assert.deepEqual(laneOf(record, 2).questions, []);
});

test("a question asked before the window that still waits is there", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(600);

	assert.deepEqual(numbersOf(laneOf(record)), [1]);
});

test("a question answered in the window is there, with its answer", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(500);
	answer(record, 1, 1);
	record.atSecond(600);

	const [question] = laneOf(record).questions;

	assert.equal(question?.state, "answered");
	assert.equal(question?.answer, "Yes");
	assert.equal(question?.where, "terminal");
	assert.equal(question?.answeredAt?.toString(), "2026-12-04T12:08:20Z");
});

test("a question answered at the window's first moment is there", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(480);
	answer(record, 1, 1);
	record.atSecond(600);

	assert.deepEqual(numbersOf(laneOf(record)), [1]);
});

test("a question answered before the window is not there", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(479);
	answer(record, 1, 1);
	record.atSecond(600);

	assert.deepEqual(laneOf(record).questions, []);
});

test("a longer window has a question answered earlier", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(479);
	answer(record, 1, 1);
	record.atSecond(600);

	assert.deepEqual(numbersOf(laneOf(record, 1, 5)), [1]);
});

test("a question closed in the window by asking again is there, closed, before the new one", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1, "The first question");
	record.atSecond(550);
	ask(record, 1, "The second question");
	record.atSecond(600);

	const { questions } = laneOf(record);

	assert.deepEqual(
		questions.map(({ number, state }) => [number, state]),
		[
			[1, "closed"],
			[2, "open"],
		],
	);
	assert.equal(questions[0]?.closedAt?.toString(), "2026-12-04T12:09:10Z");
});

test("a question closed at the window's first moment is there", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1, "The first question");
	record.atSecond(480);
	ask(record, 1, "The second question");
	record.atSecond(600);

	assert.deepEqual(numbersOf(laneOf(record)), [1, 2]);
});

test("a question closed before the window is not there", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1, "The first question");
	record.atSecond(30);
	ask(record, 1, "The second question");
	record.atSecond(600);

	assert.deepEqual(numbersOf(laneOf(record)), [2]);
});

test("the questions of two sessions are each in their own lane", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(25);
	ask(record, 2);
	record.atSecond(30);

	assert.deepEqual(numbersOf(laneOf(record, 1)), [1]);
	assert.deepEqual(numbersOf(laneOf(record, 2)), [2]);
});

test("reading the questions adds no event", () => {
	const record = recordWithSessions();
	record.atSecond(20);
	ask(record, 1);
	record.atSecond(30);
	const before = record.log.getAllEvents().length;

	laneOf(record);
	laneOf(record);

	assert.equal(record.log.getAllEvents().length, before);
});
