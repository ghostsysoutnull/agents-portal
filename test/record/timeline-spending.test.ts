import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { TimelineAnswer } from "../../src/record/timeline.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

const DEVELOPER = { subAgentId: "developer-1", subAgentType: "developer" };

type Setup = PortalRecord & {
	// Moves the clock to so many seconds after noon.
	readonly atSecond: (seconds: number) => void;
};

// The project AP has the sessions 1 and 2, opened at noon by the Claude Code
// sessions FIRST and SECOND.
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

// A model request made so many seconds after noon, of $0.25 and 20 output
// tokens.
function modelRequest(
	claudeCodeSessionId: string,
	second: number,
	more: {
		costUsd?: number;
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

// The trace, each moment as its time of day, its money, its output tokens and
// its requests.
function traceOf({ spending }: TimelineAnswer) {
	return spending.trace.map((moment) => [
		timeOfDay(moment.at),
		moment.costUsd,
		moment.outputTokens,
		moment.requests,
	]);
}

// The times of day of the trace's moments.
function momentsOf(answer: TimelineAnswer): string[] {
	return answer.spending.trace.map((moment) => timeOfDay(moment.at));
}

// A session's figure of now, or nothing when its lane has none.
function spendingOf(answer: TimelineAnswer, session: number) {
	const lane = answer.sessions.find((one) => one.session === session);
	assert.ok(lane, `session ${session} has a lane`);
	return lane.spending;
}

function timeOfDay(time: Temporal.Instant): string {
	return time.toString().slice(11, -1);
}

test("with no model request the project's figure of now is 0, and the trace is empty", () => {
	const record = recordWithSessions();
	record.atSecond(73);

	const { spending } = record.timeline.getOf("AP", 2);

	assert.deepEqual(spending, {
		now: { costUsd: 0, outputTokens: 0, requests: 0 },
		trace: [],
	});
});

test("the figure of now adds up the money, the output tokens and the count of its requests", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([
		modelRequest(FIRST, 62),
		modelRequest(FIRST, 66, { costUsd: 0.5, outputTokens: 1_500 }),
	]);

	const { spending } = record.timeline.getOf("AP", 2);

	assert.deepEqual(spending.now, {
		costUsd: 0.75,
		outputTokens: 1_520,
		requests: 2,
	});
});

test("the figure of now counts from 60 seconds before the answer, and not the moment of the answer", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 9.999),
		modelRequest(FIRST, 10),
		modelRequest(FIRST, 69.999),
		modelRequest(FIRST, 70),
	]);

	const { spending } = record.timeline.getOf("AP", 2);

	assert.equal(spending.now.requests, 2);
});

test("the trace has the project's figure at the start of each step that counts a request", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([
		modelRequest(FIRST, 62),
		modelRequest(FIRST, 67, { costUsd: 0.5, outputTokens: 1_500 }),
	]);

	const trace = traceOf(record.timeline.getOf("AP", 2));

	assert.deepEqual(trace, [
		["12:01:05", 0.25, 20, 1],
		["12:01:10", 0.75, 1_520, 2],
	]);
});

test("a request made at the very start of a step counts from the next moment on", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([modelRequest(FIRST, 64.999), modelRequest(SECOND, 65)]);

	const trace = traceOf(record.timeline.getOf("AP", 2));

	assert.deepEqual(trace, [
		["12:01:05", 0.25, 20, 1],
		["12:01:10", 0.5, 40, 2],
	]);
});

test("a request stays in the trace for 60 seconds, the moment 60 seconds after it included", () => {
	const record = recordWithSessions();
	record.atSecond(15);
	record.reports.take([modelRequest(FIRST, 10)]);
	record.atSecond(78);

	const answer = record.timeline.getOf("AP", 2);

	const moments = momentsOf(answer);
	assert.deepEqual(
		[moments.length, moments.at(0), moments.at(-1), answer.spending.now],
		[12, "12:00:15", "12:01:10", { costUsd: 0, outputTokens: 0, requests: 0 }],
	);
});

test("the trace's first moment is the start of the step that holds the window's start", () => {
	const record = recordWithSessions();
	record.atSecond(455);
	record.reports.take([modelRequest(FIRST, 450)]);
	record.atSecond(603);

	const moments = momentsOf(record.timeline.getOf("AP", 2));

	assert.deepEqual(moments, [
		"12:08:00",
		"12:08:05",
		"12:08:10",
		"12:08:15",
		"12:08:20",
		"12:08:25",
		"12:08:30",
	]);
});

test("the trace's last moment is the start of the step that holds the time of the answer", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([modelRequest(FIRST, 71)]);

	const answer = record.timeline.getOf("AP", 2);

	assert.deepEqual([momentsOf(answer), answer.spending.now.requests], [[], 1]);
});

test("a wider window has the moments a narrower one leaves out", () => {
	const record = recordWithSessions();
	record.atSecond(25);
	record.reports.take([modelRequest(FIRST, 20)]);
	record.atSecond(603);

	const two = momentsOf(record.timeline.getOf("AP", 2));
	const thirty = momentsOf(record.timeline.getOf("AP", 30));

	assert.deepEqual(
		[two, thirty.length, thirty.at(0), thirty.at(-1)],
		[[], 12, "12:00:25", "12:01:20"],
	);
});

test("a report recorded late counts at the time it was made", () => {
	const record = recordWithSessions();
	record.atSecond(100);
	record.reports.take([modelRequest(FIRST, 20)]);

	const answer = record.timeline.getOf("AP", 2);

	const moments = momentsOf(answer);
	assert.deepEqual(
		[moments.at(0), moments.at(-1), answer.spending.now.requests],
		["12:00:25", "12:01:20", 0],
	);
});

test("the project's figure counts a session that handed off, which has no lane", () => {
	const record = recordWithSessions();
	record.atSecond(65);
	record.reports.take([modelRequest(FIRST, 62)]);
	record.atSecond(66);
	record.handoffs.record(handoffBy(1));
	record.atSecond(73);

	const answer = record.timeline.getOf("AP", 2);

	assert.deepEqual(
		[
			answer.sessions.map((lane) => lane.session),
			answer.spending.now.requests,
			traceOf(answer),
		],
		[
			[2],
			1,
			[
				["12:01:05", 0.25, 20, 1],
				["12:01:10", 0.25, 20, 1],
			],
		],
	);
});

test("a session's figure counts its own requests alone, its sub-agents' included", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([
		modelRequest(FIRST, 62),
		modelRequest(FIRST, 63, { ...DEVELOPER, costUsd: 0.5, outputTokens: 300 }),
		modelRequest(SECOND, 64, { costUsd: 1.5, outputTokens: 7 }),
	]);

	const answer = record.timeline.getOf("AP", 2);

	assert.deepEqual(
		[spendingOf(answer, 1), spendingOf(answer, 2), answer.spending.now],
		[
			{ costUsd: 0.75, outputTokens: 320, requests: 2 },
			{ costUsd: 1.5, outputTokens: 7, requests: 1 },
			{ costUsd: 2.25, outputTokens: 327, requests: 3 },
		],
	);
});

test("a session's figure counts from 60 seconds before the answer, as the project's does", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([
		modelRequest(FIRST, 9.999),
		modelRequest(FIRST, 10),
		modelRequest(FIRST, 69.999),
		modelRequest(FIRST, 70),
	]);

	const answer = record.timeline.getOf("AP", 2);

	assert.equal(spendingOf(answer, 1)?.requests, 2);
});

test("a session whose requests are all older than 60 seconds has a figure of 0", () => {
	const record = recordWithSessions();
	record.atSecond(8);
	record.reports.take([modelRequest(FIRST, 5)]);
	record.atSecond(603);

	const answer = record.timeline.getOf("AP", 2);

	assert.deepEqual(spendingOf(answer, 1), {
		costUsd: 0,
		outputTokens: 0,
		requests: 0,
	});
});

test("a session with no model request at all has no figure, beside one with a figure of 0", () => {
	const record = recordWithSessions();
	record.atSecond(8);
	record.reports.take([
		modelRequest(FIRST, 5),
		{
			kind: "tool-run",
			claudeCodeSessionId: SECOND,
			madeAt: noon.add({ seconds: 6 }),
			durationMs: 1_000,
			inputBytes: 64,
			resultBytes: 11,
			tool: "Bash",
		},
	]);
	record.atSecond(603);

	const answer = record.timeline.getOf("AP", 2);
	const second = answer.sessions.find((lane) => lane.session === 2);

	assert.deepEqual(
		[spendingOf(answer, 1)?.requests, second && "spending" in second],
		[0, false],
	);
});

test("a session whose only model request is its sub-agent's has a figure", () => {
	const record = recordWithSessions();
	record.atSecond(8);
	record.reports.take([modelRequest(FIRST, 5, DEVELOPER)]);
	record.atSecond(603);

	const answer = record.timeline.getOf("AP", 2);

	assert.equal(spendingOf(answer, 1)?.requests, 0);
});

test("another project's requests are in no figure of ours", () => {
	const record = recordWithSessions();
	record.projects.create({ key: "XX", name: "Another" }, api);
	record.sessions.open({
		project: "XX",
		agent: "Claude Code",
		claudeCodeSessionId: OTHER,
	});
	record.atSecond(73);
	record.reports.take([modelRequest(OTHER, 62)]);

	const ours = record.timeline.getOf("AP", 2);
	const theirs = record.timeline.getOf("XX", 2);

	assert.deepEqual(
		[
			ours.spending.now.requests,
			ours.spending.trace.length,
			theirs.spending.now.requests,
			theirs.spending.trace.length,
		],
		[0, 0, 1, 2],
	);
});

test("a request made exactly 60 seconds before the trace's first moment, and recorded then, is in it", () => {
	const record = recordWithSessions();
	record.atSecond(420);
	record.reports.take([modelRequest(FIRST, 420)]);
	record.atSecond(603);

	const moments = momentsOf(record.timeline.getOf("AP", 2));

	assert.deepEqual(moments, ["12:08:00"]);
});

test("a request made just more than 60 seconds before the trace's first moment is in no moment", () => {
	const record = recordWithSessions();
	record.atSecond(420);
	record.reports.take([modelRequest(FIRST, 419.999)]);
	record.atSecond(603);

	const moments = momentsOf(record.timeline.getOf("AP", 2));

	assert.deepEqual(moments, []);
});

test("money of less than a cent adds up as it is, with no rounding", () => {
	const record = recordWithSessions();
	record.atSecond(73);
	record.reports.take([
		modelRequest(FIRST, 62, { costUsd: 0.001 }),
		modelRequest(FIRST, 63, { costUsd: 0.002 }),
	]);

	const answer = record.timeline.getOf("AP", 2);

	assert.deepEqual(
		[
			answer.spending.now.costUsd,
			answer.spending.trace.map((moment) => moment.costUsd),
			spendingOf(answer, 1)?.costUsd,
		],
		[0.001 + 0.002, [0.001 + 0.002, 0.001 + 0.002], 0.001 + 0.002],
	);
});

test("when the answer is at the very start of a step, the trace's last moment is the figure of now", () => {
	const record = recordWithSessions();
	record.atSecond(70);
	record.reports.take([modelRequest(FIRST, 62)]);

	const answer = record.timeline.getOf("AP", 2);

	const last = answer.spending.trace.at(-1);
	assert.deepEqual(
		[last?.at.toString(), last?.requests, answer.spending.now],
		[
			answer.asOf.toString(),
			1,
			{ costUsd: 0.25, outputTokens: 20, requests: 1 },
		],
	);
});

test("a session of another project with the same number gives our session no figure", () => {
	const record = recordWithSessions();
	record.projects.create({ key: "XX", name: "Another" }, api);
	record.sessions.open({
		project: "XX",
		agent: "Claude Code",
		claudeCodeSessionId: OTHER,
	});
	record.atSecond(73);
	record.reports.take([modelRequest(OTHER, 62)]);

	const ours = record.timeline
		.getOf("AP", 2)
		.sessions.find((lane) => lane.session === 1);
	const theirs = record.timeline.getOf("XX", 2);

	assert.deepEqual(
		[ours && "spending" in ours, spendingOf(theirs, 1)?.requests],
		[false, 1],
	);
});

test("the project's figure counts a session that was found dead, which has no lane", () => {
	const record = recordWithSessions();
	record.atSecond(8);
	record.reports.take([modelRequest(FIRST, 5)]);
	record.atSecond(1_860);
	record.signsOfLife.record({ project: "AP", session: 2 });
	record.atSecond(1_862);

	const answer = record.timeline.getOf("AP", 30);

	const moments = momentsOf(answer);
	assert.deepEqual(
		[
			answer.sessions.map((lane) => lane.session),
			moments.length,
			moments.at(0),
			moments.at(-1),
		],
		[[2], 2, "12:01:00", "12:01:05"],
	);
});
