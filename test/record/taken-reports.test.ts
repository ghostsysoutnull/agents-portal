import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const UNKNOWN = "99999999-9999-4999-8999-999999999999";

// The projects AP and XY, each with a session 1 opened at noon: that of AP by
// the Claude Code session FIRST, that of XY by SECOND.
function recordWithSessions(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	for (const [key, claudeCodeSessionId] of [
		["AP", FIRST],
		["XY", SECOND],
	] as const) {
		record.projects.create({ key, name: key }, { kind: "api" });
		record.sessions.open({
			project: key,
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return record;
}

// A tool run made so many minutes after noon.
function toolRun(claudeCodeSessionId: string, minute: number): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		tool: "Bash",
		durationMs: 60,
		inputBytes: 64,
		resultBytes: 11,
	};
}

test("taking reports answers how many each session got", () => {
	const record = recordWithSessions();

	const taken = record.reports.take([
		toolRun(FIRST, 1),
		toolRun(SECOND, 1),
		toolRun(FIRST, 2),
	]);

	assert.deepEqual(taken, {
		sessions: [
			{ project: "AP", session: 1, recorded: 2, dropped: 0 },
			{ project: "XY", session: 1, recorded: 1, dropped: 0 },
		],
		claudeCodeSessionsWithoutSession: [],
	});
});

test("a report made before the lead counts as dropped for its session", () => {
	const record = recordWithSessions();

	const taken = record.reports.take([toolRun(FIRST, -1), toolRun(FIRST, 1)]);

	assert.deepEqual(taken.sessions, [
		{ project: "AP", session: 1, recorded: 1, dropped: 1 },
	]);
});

test("a Claude Code session that opened no session is answered once as without session", () => {
	const record = recordWithSessions();

	const taken = record.reports.take([toolRun(UNKNOWN, 1), toolRun(UNKNOWN, 2)]);

	assert.deepEqual(taken, {
		sessions: [],
		claudeCodeSessionsWithoutSession: [UNKNOWN],
	});
});

test("a Claude Code session whose session has ended is answered as without session", () => {
	const record = recordWithSessions();
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Nothing.",
		learned: "Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});

	const taken = record.reports.take([toolRun(FIRST, 1)]);

	assert.deepEqual(taken, {
		sessions: [],
		claudeCodeSessionsWithoutSession: [FIRST],
	});
});

test("taking no reports answers nothing", () => {
	const record = recordWithSessions();

	const taken = record.reports.take([]);

	assert.deepEqual(taken, {
		sessions: [],
		claudeCodeSessionsWithoutSession: [],
	});
});
