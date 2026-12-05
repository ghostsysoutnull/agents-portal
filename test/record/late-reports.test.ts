import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";

const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

const MINUTE = 60_000;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the task AP-1, and the sessions 1 and 2, opened at noon by
// the Claude Code sessions FIRST and SECOND.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first task", description: "" },
		api,
	);
	for (const claudeCodeSessionId of [FIRST, SECOND]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// A model request of session 1's Claude Code session, under way from one
// minute after noon to another.
function modelRequest(from: number, to: number): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
	};
}

function toolRun(from: number, to: number): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: to }),
		tool: "Bash",
		durationMs: (to - from) * MINUTE,
		inputBytes: 64,
		resultBytes: 11,
	};
}

function subAgentFinished(minute: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: minute }),
		...EXPLORE,
		model: "claude-haiku-5-5",
	};
}

// Session 1 hands off so many minutes after noon.
function handOffAt(record: Setup, minute: number): void {
	record.atMinute(minute);
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	});
}

// The kinds of the reports recorded for session 1, in their order.
function reportsOfSession1(record: Setup): string[] {
	return record.log
		.getEvents("AP")
		.filter(
			(event) =>
				event.kind !== "session-started" &&
				event.kind !== "handoff-recorded" &&
				event.actor.kind === "session" &&
				event.actor.session === 1,
		)
		.map((event) => event.kind);
}

test("a report made before its session handed off is recorded, though it arrives after", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	assert.deepEqual(reportsOfSession1(record), ["model-request-reported"]);
});

test("a late report of each kind is recorded", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(1, 2), toolRun(2, 3), subAgentFinished(4)]);

	assert.deepEqual(reportsOfSession1(record), [
		"model-request-reported",
		"tool-run-reported",
		"sub-agent-finished",
	]);
});

test("a report made at the moment of the handoff is dropped", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(4, 5)]);

	assert.deepEqual(reportsOfSession1(record), []);
});

test("of one batch, the reports made before the handoff are recorded and the others dropped", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(7);

	record.reports.take([modelRequest(3, 4), toolRun(5, 6)]);

	assert.deepEqual(reportsOfSession1(record), ["model-request-reported"]);
});

test("a late report counts as recorded for its session", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	const taken = record.reports.take([modelRequest(3, 4)]);

	assert.deepEqual(taken, {
		sessions: [{ project: "AP", session: 1, recorded: 1, dropped: 0 }],
		claudeCodeSessionsWithoutSession: [],
	});
});

test("the reports of a batch made after the handoff count as reports with no session", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(7);

	const taken = record.reports.take([modelRequest(3, 4), toolRun(5, 6)]);

	assert.deepEqual(taken, {
		sessions: [{ project: "AP", session: 1, recorded: 1, dropped: 0 }],
		claudeCodeSessionsWithoutSession: [FIRST],
	});
});

test("a late report does not move the last sign of life of its session", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:05:00Z",
	);
});

test("a sub-agent's late reports give its run its usage and its end", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([
		{ ...modelRequest(2, 3), ...EXPLORE },
		subAgentFinished(4),
	]);

	const [, subAgent] = record.runs.getOf("AP", 1);
	assert.deepEqual(
		[
			subAgent?.subAgentId,
			subAgent?.usage.length,
			subAgent?.finishedAt?.toString(),
		],
		["explore-1", 1, "2026-12-04T12:04:00Z"],
	);
});

test("a late report is usage of its session's main run", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	const [main] = record.runs.getOf("AP", 1);
	assert.equal(main?.usage.length, 1);
});

test("a late report belongs to the work item its session held when it was made", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	record.claims.begin({ item: "AP-1", session: 1 });
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	const [main] = record.runs.getOf("AP", 1);
	assert.deepEqual(
		main?.usage.map((entry) => entry.item),
		["AP-1"],
	);
});

test("the work of a late report is working time of its work item", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	record.claims.begin({ item: "AP-1", session: 1 });
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(2, 4)]);

	assert.equal(record.times.getOfWorkItem("AP-1").workingMs, 2 * MINUTE);
});

test("a session stays ended after a late report", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	assert.equal(record.sessions.get("AP", 1).state, "ended");
});

test("a late report does not give an ended session its work item back", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	record.claims.begin({ item: "AP-1", session: 1 });
	handOffAt(record, 5);
	record.atMinute(6);

	record.reports.take([modelRequest(3, 4)]);

	assert.deepEqual(record.claims.getHeld("AP"), []);
});

test("a session that handed off is not found dead after a late report", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);
	record.reports.take([modelRequest(3, 4)]);

	record.atMinute(40);

	const found = record.activityFeed
		.getOf("AP")
		.filter(
			(entry) => entry.what === "session-found-dead" && entry.session === 1,
		);
	assert.deepEqual(found, []);
});

test("a late report is dropped when a new session was opened with its id since", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.atMinute(7);

	record.reports.take([modelRequest(3, 4)]);

	assert.deepEqual(reportsOfSession1(record), []);
});

test("a late report made before the lead is dropped", () => {
	const record = recordWithSessions();
	handOffAt(record, 5);
	record.atMinute(6);

	const taken = record.reports.take([modelRequest(-2, -1)]);

	assert.deepEqual(taken.sessions, [
		{ project: "AP", session: 1, recorded: 0, dropped: 1 },
	]);
});
