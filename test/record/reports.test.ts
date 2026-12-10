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
const UNKNOWN = "99999999-9999-4999-8999-999999999999";

const REPORT_KINDS = [
	"model-request-reported",
	"tool-run-reported",
	"sub-agent-finished",
];

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the task AP-1 and the sessions 1 and 2. The project XY has
// the session 1. All three were opened at noon. Session 1 of AP was opened by
// the Claude Code session FIRST, and session 1 of XY by SECOND. Session 2 of AP
// has no Claude Code session id.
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
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({
		project: "XY",
		agent: "Claude Code",
		claudeCodeSessionId: SECOND,
	});
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

type ModelRequestReport = Extract<Report, { kind: "model-request" }>;
type ToolRunReport = Extract<Report, { kind: "tool-run" }>;

// Each report was made so many minutes after noon.
function modelRequest(
	claudeCodeSessionId: string,
	minute: number,
): ModelRequestReport {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 2,
		outputTokens: 377,
		cacheReadTokens: 13400,
		cacheCreationTokens: 13057,
		costUsd: 0.0029341,
		durationMs: 2525,
	};
}

function toolRun(claudeCodeSessionId: string, minute: number): ToolRunReport {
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

function subAgentFinished(claudeCodeSessionId: string, minute: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		subAgentId: "abfbfc96b834fdacd",
		subAgentType: "Explore",
		model: "claude-haiku-5-5",
	};
}

function handoffBy(project: string, session: number) {
	return {
		project,
		session,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

// The report events of a project, oldest first.
function reportEventsIn({ log }: Setup, project: string) {
	return log
		.getEvents(project)
		.filter((event) => REPORT_KINDS.includes(event.kind));
}

function heldIn({ claims }: Setup) {
	return claims.getHeld("AP").map(({ item, session }) => ({ item, session }));
}

test("a model request report is recorded with what it says", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 4)]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(
		{ kind: event?.kind, details: event?.details },
		{
			kind: "model-request-reported",
			details: {
				madeAt: "2026-12-04T12:04:00Z",
				model: "claude-sonnet-5-5",
				effort: "medium",
				inputTokens: 2,
				outputTokens: 377,
				cacheReadTokens: 13400,
				cacheCreationTokens: 13057,
				costUsd: 0.0029341,
				durationMs: 2525,
			},
		},
	);
});

test("a model request report of a sub-agent names the sub-agent", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([
		{
			...modelRequest(FIRST, 4),
			subAgentId: "abfbfc96b834fdacd",
			subAgentType: "Explore",
		},
	]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(
		event?.kind === "model-request-reported" && [
			event.details.subAgentId,
			event.details.subAgentType,
		],
		["abfbfc96b834fdacd", "Explore"],
	);
});

test("a model request report without an effort is recorded without one", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	const { effort: _effort, ...withoutEffort } = modelRequest(FIRST, 4);

	record.reports.take([withoutEffort]);

	const [event] = reportEventsIn(record, "AP");
	assert.equal("effort" in (event?.details ?? {}), false);
});

test("a tool run report is recorded with what it says", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([toolRun(FIRST, 4)]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(
		{ kind: event?.kind, details: event?.details },
		{
			kind: "tool-run-reported",
			details: {
				madeAt: "2026-12-04T12:04:00Z",
				tool: "Bash",
				durationMs: 60,
				inputBytes: 64,
				resultBytes: 11,
			},
		},
	);
});

test("a tool run report of a sub-agent names the sub-agent", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([
		{ ...toolRun(FIRST, 4), subAgentId: "abfbfc96b834fdacd" },
	]);

	const [event] = reportEventsIn(record, "AP");
	assert.equal(
		event?.kind === "tool-run-reported" && event.details.subAgentId,
		"abfbfc96b834fdacd",
	);
});

test("a report that a sub-agent finished is recorded with what it says", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([subAgentFinished(FIRST, 4)]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(
		{ kind: event?.kind, details: event?.details },
		{
			kind: "sub-agent-finished",
			details: {
				madeAt: "2026-12-04T12:04:00Z",
				subAgentId: "abfbfc96b834fdacd",
				subAgentType: "Explore",
				model: "claude-haiku-5-5",
			},
		},
	);
});

test("a report is recorded as done by the session of its Claude Code session id", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 4)]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(event?.actor, { kind: "session", session: 1 });
});

test("a report is recorded in the project of its session", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(SECOND, 4)]);

	assert.deepEqual(
		[reportEventsIn(record, "AP").length, reportEventsIn(record, "XY").length],
		[0, 1],
	);
});

test("the reports of one batch are recorded in their order", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([
		toolRun(FIRST, 2),
		modelRequest(FIRST, 3),
		subAgentFinished(FIRST, 4),
	]);

	assert.deepEqual(
		reportEventsIn(record, "AP").map((event) => event.kind),
		["tool-run-reported", "model-request-reported", "sub-agent-finished"],
	);
});

test("a report with a Claude Code session id that no session has is dropped", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	const before = record.log.getAllEvents().length;

	record.reports.take([modelRequest(UNKNOWN, 4)]);

	assert.equal(record.log.getAllEvents().length, before);
});

test("a dropped report does not stop the others of its batch", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(UNKNOWN, 4), toolRun(FIRST, 4)]);

	assert.deepEqual(
		reportEventsIn(record, "AP").map((event) => event.kind),
		["tool-run-reported"],
	);
});

test("a report made before its session took the lead is dropped", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, -1)]);

	assert.equal(reportEventsIn(record, "AP").length, 0);
});

test("a report made at the moment its session took the lead is recorded", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 0)]);

	assert.equal(reportEventsIn(record, "AP").length, 1);
});

test("a report made after its session handed off is dropped", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.handoffs.record(handoffBy("AP", 1));
	record.atMinute(7);

	record.reports.take([modelRequest(FIRST, 6)]);

	assert.equal(reportEventsIn(record, "AP").length, 0);
});

test("a report goes to the session opened last with its Claude Code session id", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.atMinute(10);

	record.reports.take([modelRequest(FIRST, 9)]);

	const [event] = reportEventsIn(record, "AP");
	assert.deepEqual(event?.actor, { kind: "session", session: 3 });
});

test("a report goes to the session opened last, in whichever project it is", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.sessions.open({
		project: "XY",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.atMinute(10);

	record.reports.take([modelRequest(FIRST, 9)]);

	assert.deepEqual(
		[reportEventsIn(record, "AP").length, reportEventsIn(record, "XY").length],
		[0, 1],
	);
});

test("a report is dropped when the session opened last with its id has handed off", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.handoffs.record(handoffBy("AP", 3));
	record.atMinute(10);

	record.reports.take([modelRequest(FIRST, 9)]);

	assert.equal(reportEventsIn(record, "AP").length, 0);
});

test("a report is its session's sign of life, at the time it arrives", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	record.reports.take([toolRun(FIRST, 9)]);

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:10:00Z",
	);
});

test("a dropped report is no sign of life", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	record.reports.take([toolRun(FIRST, -1)]);

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:00:00Z",
	);
});

test("a report keeps its session live", () => {
	const record = recordWithSessions();
	record.atMinute(20);
	record.reports.take([toolRun(FIRST, 19)]);

	record.atMinute(45);

	assert.equal(record.sessions.get("AP", 1).state, "live");
});

test("a report of a dead session is recorded", () => {
	const record = recordWithSessions();
	record.atMinute(45);

	record.reports.take([toolRun(FIRST, 44)]);

	assert.equal(reportEventsIn(record, "AP").length, 1);
});

test("a report brings a dead session back", () => {
	const record = recordWithSessions();
	record.atMinute(45);

	record.reports.take([toolRun(FIRST, 44)]);

	assert.equal(record.sessions.get("AP", 1).state, "live");
});

test("a report gives a dead session its work item back when it is free", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(45);

	record.reports.take([toolRun(FIRST, 44)]);

	assert.deepEqual(heldIn(record), [{ item: "AP-1", session: 1 }]);
});

test("a report does not take a work item back from the session that claimed it since", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(40);
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(45);

	record.reports.take([toolRun(FIRST, 44)]);

	assert.deepEqual(heldIn(record), [{ item: "AP-1", session: 2 }]);
});

test("a report of a live session adds its own event and no other", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	const before = record.log.getAllEvents().length;

	record.reports.take([toolRun(FIRST, 4)]);

	assert.equal(record.log.getAllEvents().length, before + 1);
});
