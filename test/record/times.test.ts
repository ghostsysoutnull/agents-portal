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

// The project AP has the task AP-1, created at noon, and the sessions 1 and 2,
// opened at noon by the Claude Code sessions FIRST and SECOND.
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

// A model request under way from one minute after noon to another.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function modelRequest(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	subAgent: object = {},
): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
		...subAgent,
	};
}

// A tool run under way from one minute after noon to another.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function toolRun(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	subAgent: object = {},
): Extract<Report, { kind: "tool-run" }> {
	return {
		kind: "tool-run",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: to }),
		tool: "Bash",
		durationMs: (to - from) * MINUTE,
		inputBytes: 64,
		resultBytes: 11,
		...subAgent,
	};
}

function handoffBy(session: number) {
	return {
		project: "AP",
		session,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

// A work item's time in minutes.
function minutesOfItem({ times }: Setup) {
	const time = times.getOfWorkItem("AP-1");
	return {
		working: time.workingMs / MINUTE,
		waiting: time.waitingMs / MINUTE,
	};
}

// A session's time in minutes.
function minutesOfSession({ times }: Setup, session = 1) {
	const time = times.getOfSession("AP", session);
	return {
		working: time.workingMs / MINUTE,
		waiting: time.waitingMs / MINUTE,
		unassignedWorking: time.unassignedWorkingMs / MINUTE,
	};
}

test("a work item that was never claimed has no working time and no waiting", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	assert.deepEqual(minutesOfItem(record), { working: 0, waiting: 0 });
});

test("a work item that is not done has no elapsed time", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	assert.equal("elapsedMs" in record.times.getOfWorkItem("AP-1"), false);
});

test("a work item's elapsed time runs from its creation to its being marked done", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(20);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(30);

	assert.equal(record.times.getOfWorkItem("AP-1").elapsedMs, 20 * MINUTE);
});

test("the time a model request was under way inside the claim is working time", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);

	record.reports.take([modelRequest(FIRST, 2, 5)]);

	assert.equal(minutesOfItem(record).working, 3);
});

test("the time a tool run was under way inside the claim is working time", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(8);

	record.reports.take([modelRequest(FIRST, 2, 5), toolRun(FIRST, 5, 7)]);

	assert.equal(minutesOfItem(record).working, 5);
});

test("a sub-agent working at the same moment as the main agent is not counted twice", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(9);

	record.reports.take([
		modelRequest(FIRST, 2, 6),
		modelRequest(FIRST, 4, 8, EXPLORE),
	]);

	assert.equal(minutesOfItem(record).working, 6);
});

test("a tool run that holds its sub-agent's work is not counted twice", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(9);

	record.reports.take([
		modelRequest(FIRST, 3, 4, EXPLORE),
		toolRun(FIRST, 4, 6, EXPLORE),
		{ ...toolRun(FIRST, 2, 8), tool: "Agent" },
	]);

	assert.equal(minutesOfItem(record).working, 6);
});

test("waiting is the rest of the time inside the claim", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);
	record.reports.take([modelRequest(FIRST, 2, 5)]);
	record.atMinute(10);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(30);

	assert.deepEqual(minutesOfItem(record), { working: 3, waiting: 7 });
});

test("a claim that is still held is counted up to now", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);
	record.reports.take([modelRequest(FIRST, 2, 5)]);

	record.atMinute(10);

	assert.deepEqual(minutesOfItem(record), { working: 3, waiting: 7 });
});

test("work outside the claim is not the work item's", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(9);

	record.reports.take([modelRequest(FIRST, 1, 3), modelRequest(FIRST, 6, 8)]);

	assert.equal(minutesOfItem(record).working, 2);
});

test("work under way when the claim began counts from the claim", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(8);

	record.reports.take([modelRequest(FIRST, 3, 7)]);

	assert.equal(minutesOfItem(record).working, 2);
});

test("work under way when the claim ended counts up to its end", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(8);

	record.reports.take([toolRun(FIRST, 3, 7)]);

	assert.deepEqual(minutesOfItem(record), { working: 2, waiting: 3 });
});

test("the work of another session at the same time is not the work item's", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);

	record.reports.take([modelRequest(SECOND, 2, 5)]);

	assert.equal(minutesOfItem(record).working, 0);
});

test("the claims of two sessions on one work item add up", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(3);
	record.reports.take([modelRequest(FIRST, 1, 2)]);
	record.atMinute(5);
	record.handoffs.record(handoffBy(1));
	record.atMinute(10);
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(15);

	record.reports.take([modelRequest(SECOND, 11, 14)]);

	assert.deepEqual(minutesOfItem(record), { working: 4, waiting: 6 });
});

test("a claim that lapsed is counted up to its session's last sign of life", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 8, 9)]);

	record.atMinute(50);

	assert.deepEqual(minutesOfItem(record), { working: 1, waiting: 9 });
});

test("a session with no reports has no working time", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	assert.deepEqual(minutesOfSession(record), {
		working: 0,
		waiting: 0,
		unassignedWorking: 0,
	});
});

test("a session's working time is the time any of its runs was working", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([
		modelRequest(FIRST, 1, 3),
		modelRequest(FIRST, 2, 4, EXPLORE),
	]);

	assert.equal(minutesOfSession(record).working, 3);
});

test("a session's waiting is the time inside its claims that it was not working", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(10);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(12);

	record.reports.take([modelRequest(FIRST, 1, 2), modelRequest(FIRST, 6, 8)]);

	assert.deepEqual(minutesOfSession(record), {
		working: 3,
		waiting: 3,
		unassignedWorking: 1,
	});
});

test("a session's time holds none of another session's", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(SECOND, 1, 3)]);

	assert.equal(minutesOfSession(record).working, 0);
});

test("work under way when the session took the lead counts from the lead", () => {
	const record = recordWithSessions();
	record.atMinute(3);

	record.reports.take([{ ...toolRun(FIRST, 0, 2), durationMs: 5 * MINUTE }]);

	assert.equal(minutesOfSession(record).working, 2);
});

test("a run's working time is the time it was working itself", () => {
	const record = recordWithSessions();
	record.atMinute(6);
	record.reports.take([
		modelRequest(FIRST, 1, 3),
		modelRequest(FIRST, 2, 5, EXPLORE),
		toolRun(FIRST, 4, 5, EXPLORE),
	]);

	const runs = record.runs.getOf("AP", 1);

	assert.deepEqual(
		runs.map((run) => run.workingMs / MINUTE),
		[2, 3],
	);
});

test("a run with no reports has no working time", () => {
	const record = recordWithSessions();

	const [main] = record.runs.getOf("AP", 1);

	assert.equal(main?.workingMs, 0);
});

test("the runs that worked on a work item hold only their working time inside its claims", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(9);
	record.reports.take([modelRequest(FIRST, 1, 3), modelRequest(FIRST, 6, 8)]);

	const [main] = record.runs.getOfWorkItem("AP-1");

	assert.equal((main?.workingMs ?? 0) / MINUTE, 2);
});
