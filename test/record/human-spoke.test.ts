import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, PromptFrom } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-09T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const OF_XY = "33333333-3333-4333-8333-333333333333";

type Setup = {
	readonly record: PortalRecord;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP with the task AP-1 and the sessions 1 and 2, opened at noon
// by the Claude Code sessions FIRST and SECOND, and the project XY with its
// session 1, opened at noon by OF_XY. Telegram is on for AP.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first task", description: "" },
		api,
	);
	for (const [project, claudeCodeSessionId] of [
		["AP", FIRST],
		["AP", SECOND],
		["XY", OF_XY],
	] as const) {
		record.sessions.open({
			project,
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	return {
		record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// A prompt made so many minutes after noon.
function prompt(
	claudeCodeSessionId: string,
	from: PromptFrom,
	minute: number,
): Report {
	return {
		kind: "prompt",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		from,
	};
}

function humanSpokeAtOf(
	record: PortalRecord,
	project: string,
	session: number,
): string | undefined {
	return record.humanSpokeTimes.getOf(project).get(session)?.toString();
}

function atMinute(minute: number): string {
	return noon.add({ minutes: minute }).toString();
}

function promptEventsOf(record: PortalRecord, project: string) {
	return record.log
		.getEvents(project)
		.filter((event) => event.kind === "prompt-reported");
}

// Session 1 of AP asks a question, which is answered as given.
function askAndAnswer(
	record: PortalRecord,
	answer: (question: number) => void,
): void {
	const { number } = record.questions.ask({
		project: "AP",
		session: 1,
		text: "Which one?",
		options: ["This", "That"],
	});
	answer(number);
}

test("a prompt is recorded as done by its session, with when it was made and whose it is", () => {
	const { record, atMinute: at } = recordWithSessions();
	at(3);

	record.reports.take([prompt(FIRST, "human", 2)]);

	const [event] = promptEventsOf(record, "AP");
	assert.deepEqual(
		{ actor: event?.actor, details: event?.details },
		{
			actor: { kind: "session", session: 1 },
			details: { madeAt: atMinute(2), from: "human" },
		},
	);
});

test("a prompt that is not known is recorded as one from unknown", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "unknown", 2)]);

	assert.equal(promptEventsOf(record, "AP")[0]?.details.from, "unknown");
});

test("a prompt made before its session took the lead is dropped", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", -1)]);

	assert.deepEqual(promptEventsOf(record, "AP"), []);
});

test("a prompt is a sign of life of its session", () => {
	const { record, atMinute: at } = recordWithSessions();
	at(20);

	record.reports.take([prompt(FIRST, "unknown", 19)]);

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		atMinute(20),
	);
});

test("a prompt of a session found dead brings it back", () => {
	const { record, atMinute: at } = recordWithSessions();
	at(45);

	record.reports.take([prompt(FIRST, "unknown", 44)]);

	assert.equal(record.sessions.get("AP", 1).state, "live");
});

test("a session the human has not spoken to since spoke last at its start", () => {
	const { record } = recordWithSessions();

	assert.equal(humanSpokeAtOf(record, "AP", 1), noon.toString());
});

test("a prompt of the human's counts at the time it was made, not when it arrived", () => {
	const { record, atMinute: at } = recordWithSessions();
	at(9);

	record.reports.take([prompt(FIRST, "human", 7)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(7));
});

test("of several prompts of the human's the one made last counts, whatever the order they arrived in", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", 8), prompt(FIRST, "human", 5)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(8));
});

test("of a thousand and more prompts of the human's, arrived newest first, the one made last counts", () => {
	const { record } = recordWithSessions();
	const prompts = Array.from({ length: 1_200 }, (_, second) => ({
		...prompt(FIRST, "human", 0),
		madeAt: noon.add({ seconds: second }),
	})).reverse();

	record.reports.take(prompts);

	assert.equal(
		humanSpokeAtOf(record, "AP", 1),
		noon.add({ seconds: 1_199 }).toString(),
	);
});

test("a session whose last prompt is not known has no time the human last spoke", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", 2), prompt(FIRST, "unknown", 4)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), undefined);
});

test("a prompt of the human's after one that is not known brings the time back", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "unknown", 2), prompt(FIRST, "human", 4)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(4));
});

test("the last prompt is the one made last, not the one that arrived last", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", 4), prompt(FIRST, "unknown", 2)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(4));
});

test("of two prompts made at one moment the one recorded later is the last: one not known after the human's", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", 4), prompt(FIRST, "unknown", 4)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), undefined);
});

test("of two prompts made at one moment the one recorded later is the last: the human's after one not known", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "unknown", 4), prompt(FIRST, "human", 4)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(4));
});

test("an answer at the terminal to a question of the session counts at the time it was recorded", () => {
	const { record, atMinute: at } = recordWithSessions();

	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerAtTerminal({
			project: "AP",
			session: 1,
			question,
			answer: "This",
		});
	});

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(6));
});

test("an answer on Telegram to a question of the session counts", () => {
	const { record, atMinute: at } = recordWithSessions();

	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnTelegram({
			project: "AP",
			question,
			answer: "This",
		});
	});

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(6));
});

test("an answer on the page to a question of the session counts", () => {
	const { record, atMinute: at } = recordWithSessions();

	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(6));
});

test("an answer to a question of another session does not count for this one", () => {
	const { record, atMinute: at } = recordWithSessions();

	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});

	assert.equal(humanSpokeAtOf(record, "AP", 2), noon.toString());
});

test("an answer recorded after a prompt of the human's made before it counts", () => {
	const { record, atMinute: at } = recordWithSessions();
	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});
	at(9);

	record.reports.take([prompt(FIRST, "human", 5)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(6));
});

test("a prompt of the human's made after an answer counts", () => {
	const { record, atMinute: at } = recordWithSessions();
	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});
	at(9);

	record.reports.take([prompt(FIRST, "human", 8)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(8));
});

test("an answer does not bring back a time that is not known", () => {
	const { record, atMinute: at } = recordWithSessions();
	record.reports.take([prompt(FIRST, "unknown", 2)]);

	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});

	assert.equal(humanSpokeAtOf(record, "AP", 1), undefined);
});

test("an answer given while the time was not known counts once a prompt of the human's brings it back", () => {
	const { record, atMinute: at } = recordWithSessions();
	record.reports.take([prompt(FIRST, "unknown", 2)]);
	askAndAnswer(record, (question) => {
		at(6);
		record.questions.answerOnPage({ project: "AP", question, answer: "This" });
	});

	record.reports.take([prompt(FIRST, "human", 4)]);

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(6));
});

test("each session has the time of its own prompts", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "human", 3), prompt(SECOND, "human", 5)]);

	assert.deepEqual(
		[humanSpokeAtOf(record, "AP", 1), humanSpokeAtOf(record, "AP", 2)],
		[atMinute(3), atMinute(5)],
	);
});

test("a session of the same number in another project keeps its own time", () => {
	const { record } = recordWithSessions();

	record.reports.take([prompt(FIRST, "unknown", 3)]);

	assert.equal(humanSpokeAtOf(record, "XY", 1), noon.toString());
});

test("a session that handed off keeps the time it had", () => {
	const { record, atMinute: at } = recordWithSessions();
	record.reports.take([prompt(FIRST, "human", 3)]);
	at(10);

	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	assert.equal(humanSpokeAtOf(record, "AP", 1), atMinute(3));
});

test("a project with no sessions has no times", () => {
	const { record } = recordWithSessions();
	record.projects.create({ key: "NEW", name: "A new project" }, api);

	assert.deepEqual([...record.humanSpokeTimes.getOf("NEW")], []);
});

test("the times of a project that does not exist are refused", () => {
	const { record } = recordWithSessions();

	assert.throws(
		() => record.humanSpokeTimes.getOf("NOPE"),
		UnknownProjectError,
	);
});
