import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type {
	TimelineRun,
	TimelineSession,
} from "../../src/record/timeline.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

const DEVELOPER = { subAgentId: "developer-1", subAgentType: "developer" };

type Setup = PortalRecord & {
	// Moves the clock to so many seconds after noon.
	readonly atSecond: (seconds: number) => void;
};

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
		atSecond: (seconds) => {
			now = noon.add({ seconds });
		},
	};
}

// A model request made so many seconds after noon, with 20 output tokens.
function modelRequest(
	claudeCodeSessionId: string,
	second: number,
	more: {
		outputTokens?: number;
		subAgentId?: string;
		subAgentType?: string;
	} = {},
): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ milliseconds: Math.round(second * 1000) }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: 3_000,
		...more,
	};
}

// A tool run made so many seconds after noon.
function toolRun(
	claudeCodeSessionId: string,
	second: number,
	run: { tool: string; subAgentId?: string },
): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId,
		madeAt: noon.add({ seconds: second }),
		durationMs: 1_000,
		inputBytes: 64,
		resultBytes: 11,
		...run,
	};
}

function subAgentFinished(claudeCodeSessionId: string, second: number): Report {
	return {
		kind: "sub-agent-finished",
		claudeCodeSessionId,
		madeAt: noon.add({ seconds: second }),
		...DEVELOPER,
		model: "claude-sonnet-5-5",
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

// The session's lane in the timeline of the last 2 minutes.
function laneOf(record: Setup, session = 1, minutes = 2): TimelineSession {
	const lane = record.timeline
		.getOf("AP", minutes)
		.sessions.find((one) => one.session === session);
	assert.ok(lane, `session ${session} has a lane`);
	return lane;
}

function mainRunOf(record: Setup, session = 1, minutes = 2): TimelineRun {
	const [main] = laneOf(record, session, minutes).runs;
	assert.ok(main);
	return main;
}

// A run's steps, each as the time of day of its start, its requests, its
// output tokens, its tools and the time of day it was recorded.
function stepsOf(run: TimelineRun) {
	return run.steps.map((step) => [
		timeOfDay(step.at),
		step.requests,
		step.outputTokens,
		step.tools,
		timeOfDay(step.recordedAt),
	]);
}

function timeOfDay(time: Temporal.Instant): string {
	return time.toString().slice(11, -1);
}

function whatHappened(lane: TimelineSession): string[] {
	return lane.happened.map((entry) => entry.what);
}

test("the timeline is as of the clock's time, and from so many minutes before", () => {
	const record = recordWithSessions();
	record.atSecond(603);

	const two = record.timeline.getOf("AP", 2);
	const thirty = record.timeline.getOf("AP", 30);

	assert.deepEqual(
		[two.asOf.toString(), two.from.toString(), thirty.from.toString()],
		["2026-12-04T12:10:03Z", "2026-12-04T12:08:03Z", "2026-12-04T11:40:03Z"],
	);
});

test("a timeline asked for at a given time is as of that time, not the clock's", () => {
	const record = recordWithSessions();
	record.atSecond(603);
	const asked = noon.add({ seconds: 600 });

	const timeline = record.timeline.getOf("AP", 2, asked);

	assert.deepEqual(
		[timeline.asOf.toString(), timeline.from.toString()],
		["2026-12-04T12:10:00Z", "2026-12-04T12:08:00Z"],
	);
});

test("the live sessions each have a lane, oldest first", () => {
	const record = recordWithSessions();

	const { sessions } = record.timeline.getOf("AP", 2);

	assert.deepEqual(
		sessions.map((lane) => lane.session),
		[1, 2],
	);
});

test("a session that handed off has no lane", () => {
	const record = recordWithSessions();
	record.atSecond(30);
	record.handoffs.record(handoffBy(1));
	record.atSecond(40);

	const { sessions } = record.timeline.getOf("AP", 2);

	assert.deepEqual(
		sessions.map((lane) => lane.session),
		[2],
	);
});

test("a session with no reports has its main run, with no steps", () => {
	const record = recordWithSessions();
	record.atSecond(30);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.startedAt.toString(), run.steps]),
		[[undefined, "2026-12-04T12:00:00Z", []]],
	);
});

test("a run has its models, and no usage, working time or last tool run", () => {
	const record = recordWithSessions();
	record.atSecond(30);
	record.reports.take([
		modelRequest(FIRST, 20),
		toolRun(FIRST, 25, { tool: "Bash" }),
	]);

	const main = mainRunOf(record);

	assert.deepEqual(Object.keys(main).sort(), [
		"lastReportAt",
		"models",
		"startedAt",
		"steps",
	]);
	assert.equal(main.lastReportAt?.toString(), "2026-12-04T12:00:25Z");
});

test("a model request is in the step that holds the time it was made", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 67)]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:05", 1, 20, [], "12:01:10"]]);
});

test("a step begins at a second that divides by 5, and ends just before the next", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 59.999),
		modelRequest(FIRST, 60),
		modelRequest(FIRST, 64.999),
		modelRequest(FIRST, 65),
	]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(
		steps.map(([at, requests]) => [at, requests]),
		[
			["12:00:55", 1],
			["12:01:00", 2],
			["12:01:05", 1],
		],
	);
});

test("the model requests of one step add up", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 61, { outputTokens: 1_200 }),
		modelRequest(FIRST, 63, { outputTokens: 300 }),
	]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:00", 2, 1_500, [], "12:01:10"]]);
});

test("a step with tool runs alone has no requests and no output tokens", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([toolRun(FIRST, 62, { tool: "Bash" })]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:00", 0, 0, ["Bash"], "12:01:10"]]);
});

test("a step names each tool once, in the order their reports were recorded", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		toolRun(FIRST, 64, { tool: "Read" }),
		toolRun(FIRST, 61, { tool: "Bash" }),
		toolRun(FIRST, 62, { tool: "Read" }),
		modelRequest(FIRST, 63),
	]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:00", 1, 20, ["Read", "Bash"], "12:01:10"]]);
});

test("the steps of a run are oldest first, whatever order the reports came in", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 66), modelRequest(FIRST, 31)]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(
		steps.map(([at]) => at),
		["12:00:30", "12:01:05"],
	);
});

test("a step was recorded when the newest of its reports was", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 61)]);
	record.atSecond(80);
	record.reports.take([toolRun(FIRST, 63, { tool: "Bash" })]);
	record.atSecond(90);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:00", 1, 20, ["Bash"], "12:01:20"]]);
});

test("a report recorded late is in the step of the time it was made", () => {
	const record = recordWithSessions();
	record.atSecond(170);
	record.reports.take([modelRequest(FIRST, 67)]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(steps, [["12:01:05", 1, 20, [], "12:02:50"]]);
});

test("the first step of the window is the one that holds its start", () => {
	const record = recordWithSessions();
	record.atSecond(603);
	record.reports.take([
		modelRequest(FIRST, 479),
		modelRequest(FIRST, 481),
		modelRequest(FIRST, 484),
	]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(
		steps.map(([at, requests]) => [at, requests]),
		[["12:08:00", 2]],
	);
});

test("the last step of the window is the one that holds the time of the answer", () => {
	const record = recordWithSessions();
	record.atSecond(603);
	record.reports.take([
		modelRequest(FIRST, 600),
		modelRequest(FIRST, 604),
		modelRequest(FIRST, 605),
	]);

	const steps = stepsOf(mainRunOf(record));

	assert.deepEqual(
		steps.map(([at, requests]) => [at, requests]),
		[["12:10:00", 2]],
	);
});

test("a wider window has the steps a narrower one leaves out", () => {
	const record = recordWithSessions();
	record.atSecond(603);
	record.reports.take([modelRequest(FIRST, 100), modelRequest(FIRST, 590)]);

	const narrow = stepsOf(mainRunOf(record, 1, 2));
	const wide = stepsOf(mainRunOf(record, 1, 10));

	assert.deepEqual(
		[narrow.map(([at]) => at), wide.map(([at]) => at)],
		[["12:09:50"], ["12:01:40", "12:09:50"]],
	);
});

test("a sub-agent's reports are its own run's steps, not the main run's", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 31),
		modelRequest(FIRST, 62, DEVELOPER),
		toolRun(FIRST, 66, { tool: "Edit", subAgentId: DEVELOPER.subAgentId }),
	]);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.subAgentType, stepsOf(run)]),
		[
			[undefined, undefined, [["12:00:30", 1, 20, [], "12:01:10"]]],
			[
				"developer-1",
				"developer",
				[
					["12:01:00", 1, 20, [], "12:01:10"],
					["12:01:05", 0, 0, ["Edit"], "12:01:10"],
				],
			],
		],
	);
});

test("a session's reports are not in another session's lane", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 62),
		toolRun(SECOND, 66, { tool: "Bash" }),
	]);

	const first = stepsOf(mainRunOf(record, 1));
	const second = stepsOf(mainRunOf(record, 2));

	assert.deepEqual(
		[first, second],
		[
			[["12:01:00", 1, 20, [], "12:01:10"]],
			[["12:01:05", 0, 0, ["Bash"], "12:01:10"]],
		],
	);
});

test("a sub-agent that finished in the window has its run, with when it finished", () => {
	const record = recordWithSessions();
	record.atSecond(150);
	record.reports.take([
		modelRequest(FIRST, 62, DEVELOPER),
		subAgentFinished(FIRST, 80),
	]);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.finishedAt?.toString()]),
		[
			[undefined, undefined],
			["developer-1", "2026-12-04T12:01:20Z"],
		],
	);
});

test("a sub-agent that finished at the window's start has its run", () => {
	const record = recordWithSessions();
	record.atSecond(200);
	record.reports.take([
		modelRequest(FIRST, 62, DEVELOPER),
		subAgentFinished(FIRST, 80),
	]);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => run.subAgentId),
		[undefined, "developer-1"],
	);
});

test("a sub-agent that finished before the window has no run in it", () => {
	const record = recordWithSessions();
	record.atSecond(201);
	record.reports.take([
		modelRequest(FIRST, 62, DEVELOPER),
		subAgentFinished(FIRST, 80),
	]);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => run.subAgentId),
		[undefined],
	);
});

test("a sub-agent that has not finished has its run, however long ago it began", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 62, DEVELOPER)]);
	record.atSecond(1_000);

	const { runs } = laneOf(record);

	assert.deepEqual(
		runs.map((run) => [run.subAgentId, run.startedAt.toString(), run.steps]),
		[
			[undefined, "2026-12-04T12:00:00Z", []],
			["developer-1", "2026-12-04T12:00:59Z", []],
		],
	);
});

test("what a session did in the window is what happened in its lane, oldest first", () => {
	const record = recordWithSessions();
	record.atSecond(30);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atSecond(40);
	record.notes.add({ item: "AP-1", text: "A remark." }, sessionOne);
	record.atSecond(50);

	const first = whatHappened(laneOf(record, 1));
	const second = whatHappened(laneOf(record, 2));

	assert.deepEqual(
		[first, second],
		[
			["session-took-lead", "item-claimed", "note-added"],
			["session-took-lead"],
		],
	);
});

test("an entry of what happened is the feed's own entry", () => {
	const record = recordWithSessions();
	record.atSecond(40);
	record.notes.add({ item: "AP-1", text: "A remark." }, sessionOne);
	record.atSecond(50);

	const note = laneOf(record).happened.at(-1);
	const [newest] = record.activityFeed.getOf("AP");

	assert.equal(newest?.what, "note-added");
	assert.deepEqual(
		{ ...note, at: note?.at.toString() },
		{ ...newest, at: newest?.at.toString() },
	);
});

test("what an API caller did is in no session's lane", () => {
	const record = recordWithSessions();
	record.atSecond(40);
	record.notes.add({ item: "AP-1", text: "A remark." }, api);
	record.atSecond(50);

	const { sessions } = record.timeline.getOf("AP", 2);

	assert.deepEqual(sessions.map(whatHappened), [
		["session-took-lead"],
		["session-took-lead"],
	]);
});

test("what happened at the window's start is in it, and what happened before is not", () => {
	const record = recordWithSessions();
	record.atSecond(79);
	record.notes.add({ item: "AP-1", text: "Just before." }, sessionOne);
	record.atSecond(80);
	record.notes.add({ item: "AP-1", text: "At the start." }, sessionOne);
	record.atSecond(200);

	const { happened } = laneOf(record);

	assert.deepEqual(
		happened.map((entry) => entry.text),
		["At the start."],
	);
});

test("a sub-agent's start and end are not in what happened", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 62, DEVELOPER)]);
	record.atSecond(90);

	const running = whatHappened(laneOf(record));
	record.reports.take([subAgentFinished(FIRST, 80)]);
	const finished = whatHappened(laneOf(record));

	assert.deepEqual(
		[running, finished],
		[["session-took-lead"], ["session-took-lead"]],
	);
});

test("what happened has no limit of 50 entries", () => {
	const record = recordWithSessions();
	for (let second = 1; second <= 60; second += 1) {
		record.atSecond(second);
		record.notes.add({ item: "AP-1", text: `Remark ${second}.` }, sessionOne);
	}

	const { happened } = laneOf(record);

	assert.deepEqual(
		[happened.length, happened[1]?.text, happened.at(-1)?.text],
		[61, "Remark 1.", "Remark 60."],
	);
});

test("another project's sessions and reports are not in the timeline", () => {
	const record = recordWithSessions();
	record.projects.create({ key: "XX", name: "Another" }, api);
	record.sessions.open({
		project: "XX",
		agent: "Claude Code",
		claudeCodeSessionId: OTHER,
	});
	record.atSecond(70);
	record.reports.take([modelRequest(OTHER, 62)]);

	const ours = record.timeline.getOf("AP", 2);
	const theirs = record.timeline.getOf("XX", 2);

	assert.deepEqual(
		[
			ours.sessions.map((lane) => [lane.session, lane.runs[0]?.steps.length]),
			theirs.sessions.map((lane) => [lane.session, lane.runs[0]?.steps.length]),
		],
		[
			[
				[1, 0],
				[2, 0],
			],
			[[1, 1]],
		],
	);
});

test("reading the timeline adds no event", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 62)]);
	const before = record.log.getAllEvents().length;

	record.timeline.getOf("AP", 2);
	record.timeline.getOf("AP", 30);

	assert.equal(record.log.getAllEvents().length, before);
});
