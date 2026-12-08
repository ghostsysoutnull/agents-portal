import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { Run } from "../../src/record/runs.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";

const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };
const DEVELOPER = { subAgentId: "developer-1", subAgentType: "developer" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

type ModelRequestReport = Extract<Report, { kind: "model-request" }>;

// The project AP has the tasks AP-1 and AP-2, and the sessions 1 and 2, opened
// at noon by the Claude Code sessions FIRST and SECOND.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const title of ["The first task", "The second task"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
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

// A model request that ended so many minutes after noon and took 30 seconds.
function modelRequest(
	claudeCodeSessionId: string,
	minute: number,
	more: Partial<ModelRequestReport> = {},
): ModelRequestReport {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: 30_000,
		...more,
	};
}

// A tool run that ended so many minutes after noon and took 12 seconds.
function toolRun(
	claudeCodeSessionId: string,
	minute: number,
	subAgentId?: string,
): Extract<Report, { kind: "tool-run" }> {
	return {
		kind: "tool-run",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		tool: "Bash",
		durationMs: 12_000,
		inputBytes: 64,
		resultBytes: 11,
		...(subAgentId === undefined ? {} : { subAgentId }),
	};
}

function subAgentFinished(claudeCodeSessionId: string, minute: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		...EXPLORE,
		model: "claude-haiku-5-5",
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

// The reports arrive at the minute the clock stands at.
function runsAfter(record: Setup, reports: readonly Report[]): readonly Run[] {
	record.reports.take(reports);
	return record.runs.getOf("AP", 1);
}

function textOf(time: Temporal.Instant | undefined): string | undefined {
	return time?.toString();
}

// The work item of each usage entry of a session's runs, in their order.
function itemsOfUsage(record: Setup, session = 1): (string | undefined)[] {
	return record.runs
		.getOf("AP", session)
		.flatMap((run) => run.usage.map((entry) => entry.item));
}

test("a session with no reports has its main run, with no usage", () => {
	const record = recordWithSessions();

	const runs = record.runs.getOf("AP", 1);

	assert.deepEqual(
		runs.map((run) => [run.session, run.subAgentId, run.usage.length]),
		[[1, undefined, 0]],
	);
});

test("the main run starts when its session takes the lead", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [main] = record.runs.getOf("AP", 1);

	assert.equal(textOf(main?.startedAt), "2026-12-04T12:00:00Z");
});

test("a model request with no sub-agent is usage of the main run", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const runs = runsAfter(record, [modelRequest(FIRST, 4)]);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.usage.length]),
		[[undefined, 1]],
	);
});

test("a usage entry holds what its model request says", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [main] = runsAfter(record, [modelRequest(FIRST, 4)]);

	const [entry] = main?.usage ?? [];
	assert.deepEqual(
		{ ...entry, madeAt: textOf(entry?.madeAt) },
		{
			madeAt: "2026-12-04T12:04:00Z",
			model: "claude-sonnet-5-5",
			effort: "medium",
			inputTokens: 10,
			outputTokens: 20,
			cacheReadTokens: 30,
			cacheCreationTokens: 40,
			costUsd: 0.25,
		},
	);
});

test("a model request of a sub-agent is usage of that sub-agent's run", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const runs = runsAfter(record, [
		modelRequest(FIRST, 3),
		modelRequest(FIRST, 4, EXPLORE),
	]);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.subAgentType, run.usage.length]),
		[
			[undefined, undefined, 1],
			["explore-1", "Explore", 1],
		],
	);
});

test("each sub-agent has a run of its own, in the order they began", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const runs = runsAfter(record, [
		modelRequest(FIRST, 2, DEVELOPER),
		modelRequest(FIRST, 3, EXPLORE),
		modelRequest(FIRST, 4, DEVELOPER),
	]);

	assert.deepEqual(
		runs.map((run) => [run.subAgentType, run.usage.length]),
		[
			[undefined, 0],
			["developer", 2],
			["Explore", 1],
		],
	);
});

test("a sub-agent's run starts when its first reported request started", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 3, EXPLORE),
		modelRequest(FIRST, 4, EXPLORE),
	]);

	assert.equal(textOf(explore?.startedAt), "2026-12-04T12:02:30Z");
});

test("a tool run of a sub-agent begins its run", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [toolRun(FIRST, 3, "explore-1")]);

	assert.deepEqual(
		[explore?.subAgentId, textOf(explore?.startedAt), explore?.usage.length],
		["explore-1", "2026-12-04T12:02:48Z", 0],
	);
});

test("a sub-agent's run learns its type from the first report that names it", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [
		toolRun(FIRST, 3, "explore-1"),
		modelRequest(FIRST, 4, EXPLORE),
	]);

	assert.equal(explore?.subAgentType, "Explore");
});

test("a run's last report is the last of its model requests and tool runs", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [main, explore] = runsAfter(record, [
		modelRequest(FIRST, 1),
		modelRequest(FIRST, 2, EXPLORE),
		toolRun(FIRST, 3, "explore-1"),
		toolRun(FIRST, 4),
	]);

	assert.deepEqual(
		[textOf(main?.lastReportAt), textOf(explore?.lastReportAt)],
		["2026-12-04T12:04:00Z", "2026-12-04T12:03:00Z"],
	);
});

test("a run's last tool run is the last one reported, with its tool and when it ended", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [main] = runsAfter(record, [
		{ ...toolRun(FIRST, 2), tool: "Read" },
		toolRun(FIRST, 3),
		modelRequest(FIRST, 4),
	]);

	assert.deepEqual(
		main?.lastToolRun && {
			...main.lastToolRun,
			madeAt: textOf(main.lastToolRun.madeAt),
		},
		{ tool: "Bash", madeAt: "2026-12-04T12:03:00Z" },
	);
});

test("a tool run of a sub-agent is its run's last tool run, not the main run's", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [main, explore] = runsAfter(record, [toolRun(FIRST, 3, "explore-1")]);

	assert.deepEqual(
		[main?.lastToolRun, explore?.lastToolRun?.tool],
		[undefined, "Bash"],
	);
});

test("a run with no reports has no last report", () => {
	const record = recordWithSessions();

	const [main] = record.runs.getOf("AP", 1);

	assert.equal(main?.lastReportAt, undefined);
});

test("a sub-agent's run is not finished until Claude Code reports it", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [modelRequest(FIRST, 4, EXPLORE)]);

	assert.equal(explore?.finishedAt, undefined);
});

test("a sub-agent's run finishes when Claude Code reports that it ended", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 3, EXPLORE),
		subAgentFinished(FIRST, 4),
	]);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:04:00Z");
});

// AP-158: a sub-agent sent back keeps its id, and works again after its end.

test("a sub-agent that reports after its end is at work again, from the start of that work", () => {
	const record = recordWithSessions();
	record.atMinute(21);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 1, EXPLORE),
		subAgentFinished(FIRST, 2),
		modelRequest(FIRST, 20, EXPLORE),
	]);

	assert.equal(explore?.finishedAt, undefined);
	assert.equal(textOf(explore?.startedAgainAt), "2026-12-04T12:19:30Z");
	assert.equal(textOf(explore?.startedAt), "2026-12-04T12:00:30Z");
});

test("a sub-agent at work again finishes at its next end, with no start again", () => {
	const record = recordWithSessions();
	record.atMinute(26);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 1, EXPLORE),
		subAgentFinished(FIRST, 2),
		modelRequest(FIRST, 20, EXPLORE),
		subAgentFinished(FIRST, 25),
	]);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:25:00Z");
	assert.equal(explore?.startedAgainAt, undefined);
});

test("a sub-agent's end that arrives after its later work leaves it at work, by when each was made", () => {
	const record = recordWithSessions();
	record.atMinute(21);

	record.reports.take([modelRequest(FIRST, 1, EXPLORE)]);
	record.reports.take([modelRequest(FIRST, 20, EXPLORE)]);
	const [, explore] = runsAfter(record, [subAgentFinished(FIRST, 2)]);

	assert.equal(explore?.finishedAt, undefined);
	assert.equal(textOf(explore?.startedAgainAt), "2026-12-04T12:19:30Z");
});

test("a sub-agent whose last report was made at the moment of its end is finished", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 4, EXPLORE),
		subAgentFinished(FIRST, 4),
	]);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:04:00Z");
	assert.equal(explore?.startedAgainAt, undefined);
});

test("a sub-agent that never ended has no start again", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 1, EXPLORE),
		modelRequest(FIRST, 4, EXPLORE),
	]);

	assert.equal(explore?.startedAgainAt, undefined);
});

test("a sub-agent at work again with no later end finishes at its last report when its session hands off", () => {
	const record = recordWithSessions();
	record.atMinute(21);
	record.reports.take([
		modelRequest(FIRST, 1, EXPLORE),
		subAgentFinished(FIRST, 2),
		modelRequest(FIRST, 20, EXPLORE),
	]);
	record.atMinute(30);
	record.handoffs.record(handoffBy(1));

	const [, explore] = record.runs.getOf("AP", 1);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:20:00Z");
	assert.equal(explore?.startedAgainAt, undefined);
});

test("a sub-agent that never reported its end finishes at its last report when its session hands off", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4, EXPLORE)]);
	record.atMinute(30);
	record.handoffs.record(handoffBy(1));

	const [, explore] = record.runs.getOf("AP", 1);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:04:00Z");
});

test("a sub-agent's end reported after its session handed off is kept as its end", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4, EXPLORE)]);
	record.atMinute(6);
	record.handoffs.record(handoffBy(1));
	record.atMinute(7);
	record.reports.take([subAgentFinished(FIRST, 5)]);

	const [, explore] = record.runs.getOf("AP", 1);

	assert.equal(textOf(explore?.finishedAt), "2026-12-04T12:05:00Z");
});

test("the main run finishes when its session hands off", () => {
	const record = recordWithSessions();
	record.atMinute(7);
	record.handoffs.record(handoffBy(1));

	const [main] = record.runs.getOf("AP", 1);

	assert.equal(textOf(main?.finishedAt), "2026-12-04T12:07:00Z");
});

test("a session's runs hold no usage of another session", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	const runs = runsAfter(record, [
		modelRequest(SECOND, 3),
		modelRequest(SECOND, 4, EXPLORE),
	]);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.usage.length]),
		[[undefined, 0]],
	);
});

test("usage made while the session holds a work item belongs to that work item", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 4)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("usage made while the session holds no work item belongs to none", () => {
	const record = recordWithSessions();
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 4)]);

	assert.deepEqual(itemsOfUsage(record), [undefined]);
});

test("a sub-agent's usage belongs to the work item its session holds", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);

	record.reports.take([modelRequest(FIRST, 4, EXPLORE)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("usage made before the claim belongs to no work item, even when it arrives after", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);

	record.reports.take([modelRequest(FIRST, 4)]);

	assert.deepEqual(itemsOfUsage(record), [undefined]);
});

test("usage made at the moment of the claim belongs to the work item", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(6);

	record.reports.take([modelRequest(FIRST, 5)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("usage made before the finish belongs to the work item, even when it arrives after", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(6);

	record.reports.take([modelRequest(FIRST, 4)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("usage made after the finish belongs to no work item", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.claims.finish({ item: "AP-1", session: 1 });
	record.atMinute(7);

	record.reports.take([modelRequest(FIRST, 6)]);

	assert.deepEqual(itemsOfUsage(record), [undefined]);
});

test("usage follows the session to the next work item it claims", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(8);

	record.reports.take([modelRequest(FIRST, 4), modelRequest(FIRST, 7)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1", "AP-2"]);
});

test("a handoff leaves the usage made before it with the work item", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(4);
	record.reports.take([modelRequest(FIRST, 3)]);
	record.atMinute(5);

	record.handoffs.record(handoffBy(1));

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("a claim that lapsed ended at its session's last sign of life", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 9)]);
	// Silent for 30 minutes from minute 10, so dead at minute 40. The report
	// made at minute 50 brings the session back at minute 51.
	record.atMinute(51);

	record.reports.take([modelRequest(FIRST, 50)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1", undefined]);
});

test("usage made after a session came back to its work item belongs to it again", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(45);
	record.reports.take([toolRun(FIRST, 44)]);
	record.atMinute(47);

	record.reports.take([modelRequest(FIRST, 46)]);

	assert.deepEqual(itemsOfUsage(record), ["AP-1"]);
});

test("usage of another session on the same work item belongs to it too", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4)]);
	record.handoffs.record(handoffBy(1));
	record.atMinute(10);
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(15);

	record.reports.take([modelRequest(SECOND, 14)]);

	assert.deepEqual(
		[itemsOfUsage(record, 1), itemsOfUsage(record, 2)],
		[["AP-1"], ["AP-1"]],
	);
});

test("the runs that worked on a work item hold only their usage on it", () => {
	const record = recordWithSessions();
	record.atMinute(2);
	record.reports.take([modelRequest(FIRST, 1)]);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.reports.take([
		modelRequest(FIRST, 3),
		modelRequest(FIRST, 4, EXPLORE),
		modelRequest(SECOND, 4),
	]);

	const runs = record.runs.getOfWorkItem("AP-1");

	assert.deepEqual(
		runs.map((run) => [run.session, run.subAgentType, run.usage.length]),
		[
			[1, undefined, 1],
			[1, "Explore", 1],
		],
	);
});

test("the runs that worked on a work item come from every session that held it", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4)]);
	record.handoffs.record(handoffBy(1));
	record.atMinute(10);
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(15);
	record.reports.take([modelRequest(SECOND, 14)]);

	const runs = record.runs.getOfWorkItem("AP-1");

	assert.deepEqual(
		runs.map((run) => [run.session, run.usage.length]),
		[
			[1, 1],
			[2, 1],
		],
	);
});

test("a work item that no run worked on has no runs", () => {
	const record = recordWithSessions();

	assert.deepEqual(record.runs.getOfWorkItem("AP-2"), []);
});

test("work that began before the end it follows starts again at that end", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	const [, explore] = runsAfter(record, [
		modelRequest(FIRST, 1, EXPLORE),
		subAgentFinished(FIRST, 2),
		{
			...modelRequest(FIRST, 2, EXPLORE),
			madeAt: noon.add({ minutes: 2, seconds: 10 }),
		},
	]);

	assert.equal(textOf(explore?.startedAgainAt), "2026-12-04T12:02:00Z");
});
