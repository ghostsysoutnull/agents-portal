import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const DEVELOPER = { subAgentId: "dev-1", subAgentType: "developer" };
const TESTER = { subAgentId: "test-1", subAgentType: "tester" };

const MINUTE = 60_000;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the tasks AP-1 and AP-2, created at noon, and the
// sessions 1 and 2, opened at noon by the Claude Code sessions FIRST and
// SECOND. Session 1 holds AP-1 from noon.
function recordWithTaskHeld(): Setup {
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
	record.claims.begin({ item: "AP-1", session: 1 });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// A model request of session 1 under way from one minute after noon to
// another: 100 tokens on Sonnet at medium effort, unless it says otherwise.
function request(from: number, to: number, more: object = {}): Report {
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
		...more,
	};
}

// A tool run of the developer under way from one minute after noon to another.
function developerToolRun(from: number, to: number): Report {
	return {
		kind: "tool-run",
		claudeCodeSessionId: FIRST,
		madeAt: noon.add({ minutes: to }),
		tool: "Bash",
		durationMs: (to - from) * MINUTE,
		inputBytes: 64,
		resultBytes: 11,
		subAgentId: DEVELOPER.subAgentId,
	};
}

const OPUS = { model: "claude-opus-5-5", effort: "high" };
const HAIKU = { model: "claude-haiku-5-5", effort: "low" };

// A fault on AP-1, recorded at the clock's time.
function recordFault(record: Setup, more: object = {}): void {
	record.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			countsAgainst: "developer",
			text: "A held claim is not refused.",
			...more,
		},
		sessionOne,
	);
}

// The same record, with a fault recorded on AP-1 five minutes after noon.
function recordWithFaultAtMinuteFive(): Setup {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record);
	return record;
}

// A work item's rework as a test reads it: its requests by model, and its
// working time in minutes.
function reworkOf({ rework }: Setup, item = "AP-1") {
	const { usage, workingMs } = rework.getOfWorkItem(item);
	return {
		requests: usage.map(({ model, requests }) => [model, requests]),
		minutes: workingMs / MINUTE,
	};
}

const NO_REWORK = { requests: [], minutes: 0 };

// The models of the findings of AP-1, without their numbers.
function modelsOf({ findingModels }: Setup) {
	return findingModels
		.getOfWorkItem("AP-1")
		.map(({ number: _number, ...models }) => models);
}

// Rework

test("a work item with no finding has no rework", () => {
	const record = recordWithTaskHeld();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("what a sub-agent spends after a fault recorded since it began is rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 2,
	});
});

test("rework holds the tokens and the money of the requests after the fault", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(12);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(9, 11, DEVELOPER),
	]);

	assert.deepEqual(record.rework.getOfWorkItem("AP-1").usage, [
		{
			model: "claude-sonnet-5-5",
			effort: "medium",
			requests: 2,
			inputTokens: 20,
			outputTokens: 40,
			cacheReadTokens: 60,
			cacheCreationTokens: 80,
			costUsd: 0.5,
		},
	]);
});

test("rework is totalled by model and effort", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(12);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(8, 9, { ...DEVELOPER, ...HAIKU }),
	]);

	assert.deepEqual(reworkOf(record).requests, [
		["claude-sonnet-5-5", 1],
		["claude-haiku-5-5", 1],
	]);
});

test("a sub-agent started after the fault has no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, TESTER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a sub-agent that did nothing after the fault has no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("the main agent's run has no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3), request(6, 8)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a finding recorded as rejected causes no rework", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	record.findings.record(
		{ item: "AP-1", foundBy: "reviewer", rejected: true, text: "Not real." },
		sessionOne,
	);
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a fault that is rejected later causes no rework any more", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a fault that is withdrawn causes no rework any more", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a fault recorded before a sub-agent began does not start its rework", () => {
	const record = recordWithTaskHeld();
	record.atMinute(1);
	recordFault(record);
	record.atMinute(5);
	recordFault(record);
	record.atMinute(9);

	record.reports.take([
		request(2, 3, DEVELOPER),
		request(3, 4, DEVELOPER),
		request(6, 8, DEVELOPER),
	]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 2,
	});
});

test("rework starts at the first fault recorded since the sub-agent began, not at a later one", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	recordFault(record);
	record.atMinute(12);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(10, 11, DEVELOPER),
	]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 2]],
		minutes: 3,
	});
});

test("a request made at the very time of the fault is rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(4, 5, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 0,
	});
});

test("a sub-agent whose first request was made at the very time of the fault began after it", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(4, 5, DEVELOPER), request(6, 8, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a request under way when the fault was recorded is rework whole, and its time counts from the fault", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(4, 7, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 2,
	});
});

test("a tool run of a sub-agent after the fault is rework time", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), developerToolRun(6, 8)]);

	assert.deepEqual(reworkOf(record), { requests: [], minutes: 2 });
});

test("a moment in which two sub-agents were sent back is counted once", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(10);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(2, 4, TESTER),
		request(6, 8, DEVELOPER),
		request(7, 9, TESTER),
	]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 2]],
		minutes: 3,
	});
});

test("a report that arrives after the fault counts by the time it was made", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(10);

	record.reports.take([request(1, 3, DEVELOPER), request(3, 4, DEVELOPER)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("what a sub-agent spends after the claim ended is not the work item's rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(6);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(10);

	record.reports.take([request(1, 3, DEVELOPER), request(7, 9, DEVELOPER)]);

	assert.deepEqual(
		[reworkOf(record, "AP-1"), reworkOf(record, "AP-2")],
		[NO_REWORK, NO_REWORK],
	);
});

test("a sub-agent began on a work item with its first request on that work item", () => {
	const record = recordWithTaskHeld();
	record.atMinute(4);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(5);
	record.findings.record(
		{
			item: "AP-2",
			foundBy: "reviewer",
			countsAgainst: "main",
			text: "A gap.",
		},
		sessionOne,
	);
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	assert.deepEqual(reworkOf(record, "AP-2"), NO_REWORK);
});

test("rework time is cut to the claim on the work item", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(7);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(10);

	record.reports.take([request(1, 3, DEVELOPER), developerToolRun(6, 9)]);

	assert.equal(reworkOf(record).minutes, 1);
});

test("a sub-agent sent back in a later session has a new run there, with no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(6);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(10);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(7, 9, { ...DEVELOPER, claudeCodeSessionId: SECOND }),
	]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("a finding on a work item that was never claimed causes no rework", () => {
	const record = recordWithTaskHeld();

	record.findings.record(
		{ item: "AP-2", foundBy: "human", countsAgainst: "main", text: "Unclear." },
		api,
	);

	assert.deepEqual(reworkOf(record, "AP-2"), NO_REWORK);
});

test("when the first fault is withdrawn, rework starts at the next one", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	recordFault(record);
	record.atMinute(12);
	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(10, 11, DEVELOPER),
	]);

	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 1,
	});
});

test("each sub-agent's rework time starts at its own fault, and the times are then joined", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(10);
	recordFault(record);
	record.atMinute(13);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(6, 7, TESTER),
		request(7, 9, TESTER),
		request(11, 12, TESTER),
	]);

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 2]],
		minutes: 3,
	});
});

test("rework time is cut to the claims of the sub-agent's own session", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(6);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(10);

	record.reports.take([request(1, 3, DEVELOPER), developerToolRun(7, 9)]);

	assert.deepEqual(reworkOf(record), NO_REWORK);
});

test("rework time inside two claims on the work item is counted in both", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(7);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(9);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.atMinute(11);

	record.reports.take([request(1, 3, DEVELOPER), developerToolRun(6, 10)]);

	assert.equal(reworkOf(record).minutes, 2);
});

test("what the main agent does while a sub-agent reworks adds no rework time", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(10);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 7, DEVELOPER),
		request(6, 9),
	]);

	assert.equal(reworkOf(record).minutes, 1);
});

test("the totals of rework are in the order their first requests were made", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(11);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(2, 4, TESTER),
		request(8, 10, DEVELOPER),
		request(6, 7, { ...TESTER, ...HAIKU }),
	]);

	assert.deepEqual(reworkOf(record).requests, [
		["claude-haiku-5-5", 1],
		["claude-sonnet-5-5", 1],
	]);
});

test("a done work item still has its rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	record.claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(reworkOf(record), {
		requests: [["claude-sonnet-5-5", 1]],
		minutes: 2,
	});
});

// The model and effort of a finding's two sides

test("a side that names a run has the model and effort of that run on the work item", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, {
		foundByRun: TESTER.subAgentId,
		countsAgainstRun: DEVELOPER.subAgentId,
	});
	record.atMinute(9);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(3, 4, { ...TESTER, ...OPUS }),
	]);

	assert.deepEqual(modelsOf(record), [
		{
			foundByModel: "claude-opus-5-5",
			foundByEffort: "high",
			countsAgainstModel: "claude-sonnet-5-5",
			countsAgainstEffort: "medium",
		},
	]);
});

test("a side that names a run is never mixed: the model that spent the most is the run's", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);

	record.reports.take([
		request(1, 2, { ...DEVELOPER, ...HAIKU, outputTokens: 5 }),
		request(2, 4, DEVELOPER),
	]);

	assert.deepEqual(modelsOf(record), [
		{
			countsAgainstModel: "claude-sonnet-5-5",
			countsAgainstEffort: "medium",
		},
	]);
});

test("a side that names a run reads what the run spent after the finding too", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);

	record.reports.take([request(6, 8, DEVELOPER)]);

	assert.equal(modelsOf(record)[0]?.countsAgainstModel, "claude-sonnet-5-5");
});

test("a side that names a run reads only what the run spent on the work item", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(6);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.atMinute(10);

	record.reports.take([
		request(1, 3, DEVELOPER),
		request(7, 9, { ...DEVELOPER, ...OPUS, outputTokens: 9000 }),
	]);

	assert.equal(modelsOf(record)[0]?.countsAgainstModel, "claude-sonnet-5-5");
});

test("a named run is found in another session than the one that recorded the finding", () => {
	const record = recordWithTaskHeld();
	record.atMinute(3);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(8);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);

	record.reports.take([
		request(4, 6, { ...DEVELOPER, ...OPUS, claudeCodeSessionId: SECOND }),
	]);

	assert.equal(modelsOf(record)[0]?.countsAgainstModel, "claude-opus-5-5");
});

test("two runs of one id in two sessions are read together", () => {
	const record = recordWithTaskHeld();
	record.atMinute(3);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(8);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);

	record.reports.take([
		request(1, 2, DEVELOPER),
		request(4, 6, {
			...DEVELOPER,
			...OPUS,
			outputTokens: 9000,
			claudeCodeSessionId: SECOND,
		}),
	]);

	assert.deepEqual(modelsOf(record), [
		{ countsAgainstModel: "claude-opus-5-5", countsAgainstEffort: "high" },
	]);
});

test("of two models that spent the same in a named run, the one whose first request was earlier is chosen", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);

	record.reports.take([
		request(2, 3, { ...DEVELOPER, ...HAIKU }),
		request(1, 2, DEVELOPER),
	]);

	assert.equal(modelsOf(record)[0]?.countsAgainstModel, "claude-sonnet-5-5");
});

test("a side whose usage has no effort has a model and no effort", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainstRun: DEVELOPER.subAgentId });
	record.atMinute(9);
	const { effort: _effort, ...withNoEffort } = {
		effort: "medium",
		...request(1, 3, DEVELOPER),
	};

	record.reports.take([withNoEffort]);

	assert.deepEqual(modelsOf(record), [
		{ countsAgainstModel: "claude-sonnet-5-5" },
	]);
});

test("a sub-agent's side that names no run has no model", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER)]);

	assert.deepEqual(modelsOf(record), [{}]);
});

test("a side that names a run with no usage on the work item has no model", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);

	recordFault(record, { countsAgainstRun: "never-reported" });

	assert.deepEqual(modelsOf(record), [{}]);
});

test("the human has no model", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { foundBy: "human", countsAgainst: "human" });
	record.atMinute(9);

	record.reports.take([request(1, 3)]);

	assert.deepEqual(modelsOf(record), [{}]);
});

test("the main agent's side has the model of the main runs on the work item before the finding", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainst: "main" });
	record.atMinute(9);

	record.reports.take([request(1, 3, OPUS), request(2, 4, DEVELOPER)]);

	assert.deepEqual(modelsOf(record), [
		{ countsAgainstModel: "claude-opus-5-5", countsAgainstEffort: "high" },
	]);
});

test("what the main agent spends after the finding does not choose its model", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { foundBy: "main" });
	record.atMinute(9);

	record.reports.take([
		request(1, 3),
		request(6, 8, { ...OPUS, outputTokens: 9000 }),
	]);

	assert.deepEqual(modelsOf(record), [
		{ foundByModel: "claude-sonnet-5-5", foundByEffort: "medium" },
	]);
});

test("a main request made at the very time of the finding counts as after it", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainst: "main" });
	record.atMinute(9);

	record.reports.take([request(4, 5)]);

	assert.deepEqual(modelsOf(record), [{}]);
});

test("the main agent's side is mixed when main runs of two models spent on the work item before the finding", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainst: "main" });
	record.atMinute(9);

	record.reports.take([
		request(1, 2),
		request(2, 4, { ...OPUS, outputTokens: 9000 }),
	]);

	assert.deepEqual(modelsOf(record), [
		{
			countsAgainstModel: "claude-opus-5-5",
			countsAgainstEffort: "high",
			countsAgainstMixed: true,
		},
	]);
});

test("the main agent's side reads the main runs of every session that worked on the work item", () => {
	const record = recordWithTaskHeld();
	record.atMinute(3);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.claims.begin({ item: "AP-1", session: 2 });
	record.atMinute(8);
	recordFault(record, { foundBy: "main" });
	record.atMinute(9);

	record.reports.take([
		request(1, 2),
		request(4, 6, {
			...OPUS,
			outputTokens: 9000,
			claudeCodeSessionId: SECOND,
		}),
	]);

	assert.deepEqual(modelsOf(record), [
		{
			foundByModel: "claude-opus-5-5",
			foundByEffort: "high",
			foundByMixed: true,
		},
	]);
});

test("the main agent's side with no usage on the work item before the finding has no model", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { countsAgainst: "main" });
	record.atMinute(9);

	record.reports.take([request(1, 3, DEVELOPER), request(6, 8)]);

	assert.deepEqual(modelsOf(record), [{}]);
});

test("a rejected finding has the model of who found it and counts against no model", () => {
	const record = recordWithTaskHeld();
	record.atMinute(5);
	recordFault(record, { foundBy: "main", countsAgainst: "main" });
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);
	record.atMinute(9);

	record.reports.take([request(1, 3)]);

	assert.deepEqual(modelsOf(record), [
		{ foundByModel: "claude-sonnet-5-5", foundByEffort: "medium" },
	]);
});

test("the models are listed for each finding by its number, without the withdrawn ones", () => {
	const record = recordWithFaultAtMinuteFive();
	recordFault(record);
	recordFault(record);

	record.findings.withdraw({ item: "AP-1", number: 2 }, sessionOne);

	const numbers = record.findingModels
		.getOfWorkItem("AP-1")
		.map((models) => models.number);
	assert.deepEqual(numbers, [1, 3]);
});
