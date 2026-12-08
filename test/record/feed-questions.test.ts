import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-08T12:00:00Z");
const api: Actor = { kind: "api" };

const TEXT = "1. Which first?\nA. The page\nB. The tool";

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The projects AP and OT, each with the task 1, and the sessions 1 and 2 of
// AP, all at noon. Session 2 holds AP-1.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	for (const key of ["AP", "OT"]) {
		record.projects.create({ key, name: key }, api);
		record.workItems.create(
			{ project: key, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: "AP-1", session: 2 });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function ask(record: Setup, session: number, project = "AP"): void {
	record.questions.ask({ project, session, text: TEXT, options: [] });
}

// The feed's question entries, newest first, with their times as text.
function questionEntriesOf(record: Setup): object[] {
	return record.activityFeed
		.getOf("AP")
		.filter(({ what }) => what.startsWith("question-"))
		.map((entry: FeedEntry) => ({ ...entry, at: entry.at.toString() }));
}

test("a question asked is in the feed with its session, its number and its whole text, and no work item", () => {
	const record = recordWithSessions();
	record.atMinute(3);

	ask(record, 2);

	assert.deepEqual(questionEntriesOf(record), [
		{
			at: "2026-12-08T12:03:00Z",
			what: "question-asked",
			session: 2,
			question: 1,
			text: TEXT,
		},
	]);
});

test("an answer at the terminal is in the feed with the question's session, the answer whole and its place", () => {
	const record = recordWithSessions();
	ask(record, 1);
	record.atMinute(4);

	record.questions.answerAtTerminal({
		project: "AP",
		session: 1,
		question: 1,
		answer: "z\nand more",
	});

	assert.deepEqual(questionEntriesOf(record)[0], {
		at: "2026-12-08T12:04:00Z",
		what: "question-answered",
		session: 1,
		question: 1,
		answer: "z\nand more",
		where: "terminal",
	});
});

for (const where of ["telegram", "page"] as const) {
	test(`an answer on ${where}, recorded by no session, is in the feed with the question's session`, () => {
		const record = recordWithSessions();
		ask(record, 1);
		ask(record, 2);
		record.atMinute(5);

		const given = { project: "AP", question: 2, answer: "B" };
		if (where === "telegram") {
			record.questions.answerOnTelegram(given);
		} else {
			record.questions.answerOnPage(given);
		}

		assert.deepEqual(questionEntriesOf(record)[0], {
			at: "2026-12-08T12:05:00Z",
			what: "question-answered",
			session: 2,
			question: 2,
			answer: "B",
			where,
		});
	});
}

test("an answer names the session of its own project's question, not another project's of the same number", () => {
	const record = recordWithSessions();
	record.sessions.open({ project: "OT", agent: "Claude Code" });
	ask(record, 2);
	ask(record, 1, "OT");

	record.questions.answerOnPage({ project: "AP", question: 1, answer: "A" });

	const [answered] = record.activityFeed.getOf("AP");
	assert.equal(answered?.what, "question-answered");
	assert.equal(answered?.session, 2);
});

test("a question closed by asking again or by a handoff has no entry of its own", () => {
	const record = recordWithSessions();
	ask(record, 1);
	ask(record, 1);
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});

	const whats = record.activityFeed.getOf("AP").map(({ what }) => what);

	assert.deepEqual(whats.slice(0, 3), [
		"session-handed-off",
		"question-asked",
		"question-asked",
	]);
});

test("a question asked while its session holds a work item is never that work item's last entry", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	ask(record, 2);
	record.questions.answerAtTerminal({
		project: "AP",
		session: 2,
		question: 1,
		answer: "A",
	});

	const last = record.activityFeed.getLastOf("AP", ["AP-1"]).get("AP-1");

	assert.equal(last?.what, "item-claimed");
});

test("the timeline's what happened leaves out a question's asking and its answer", () => {
	const record = recordWithSessions();
	ask(record, 2);
	record.questions.answerOnPage({ project: "AP", question: 1, answer: "A" });

	const [, second] = record.timeline.getOf("AP", 2).sessions;

	assert.deepEqual(
		second?.happened.map(({ what }) => what),
		["session-took-lead", "item-claimed"],
	);
	assert.equal(second?.questions.length, 1);
});
