import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { ProjectTotals } from "../../src/record/totals.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const DEVELOPER = { subAgentId: "dev-1", subAgentType: "developer" };
const OTHER_DEVELOPER = { subAgentId: "dev-2", subAgentType: "developer" };
const TESTER = { subAgentId: "test-1", subAgentType: "tester" };
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

const SONNET = "claude-sonnet-5-5";
const OPUS = { model: "claude-opus-5-5", effort: "high" };
const MORE_TOKENS = { inputTokens: 500 };

const MINUTE = 60_000;

const NO_REWORK = { usage: [], workingMs: 0 };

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

function minute(minutes: number): Temporal.Instant {
	return noon.add({ minutes });
}

// A model request of session 1 under way from one minute after noon to
// another: 100 tokens on Sonnet at medium effort, unless it says otherwise.
function request(from: number, to: number, more: object = {}): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: FIRST,
		madeAt: minute(to),
		model: SONNET,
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

// The reports arrive at minute 4, before any finding of a test is recorded.
function takeAtMinuteFour(record: Setup, reports: readonly Report[]): void {
	record.atMinute(4);
	record.reports.take(reports);
}

// A fault on AP-1, recorded at the clock's time: found by the reviewer in the
// developer's work, unless it says otherwise.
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

// A finding on AP-1 recorded as rejected, at the clock's time.
function recordRejected(record: Setup, more: object = {}): void {
	record.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			rejected: true,
			text: "A report that did not hold.",
			...more,
		},
		sessionOne,
	);
}

// A fault on AP-1, recorded so many minutes after noon.
function recordFaultAt(record: Setup, minutes: number, more: object = {}) {
	record.atMinute(minutes);
	recordFault(record, more);
}

// The same record, with a fault recorded on AP-1 five minutes after noon.
function recordWithFaultAtMinuteFive(): Setup {
	const record = recordWithTaskHeld();
	recordFaultAt(record, 5);
	return record;
}

function totalsOf(
	record: Setup,
	from?: Temporal.Instant,
	project = "AP",
): ProjectTotals {
	return record.totals.getOf(project, from);
}

// The faults caught and the findings rejected.
function countsIn(record: Setup, from?: Temporal.Instant, project = "AP") {
	const { faultsCaught, findingsRejected } = totalsOf(record, from, project);
	return [faultsCaught, findingsRejected];
}

// The project's rework as a test reads it: its requests by model and effort,
// and its working time in minutes.
function reworkIn(record: Setup, from?: Temporal.Instant) {
	const { usage, workingMs } = totalsOf(record, from).rework;
	return {
		requests: usage.map(({ model, effort, requests }) => [
			model,
			effort,
			requests,
		]),
		minutes: workingMs / MINUTE,
	};
}

// Of each row of faults: whose work, on which model and effort, and how many.
function faultsByIn(record: Setup, from?: Temporal.Instant) {
	return totalsOf(record, from).faultsBy.map((row) => [
		row.countsAgainst,
		row.model,
		row.effort,
		row.faultsCaught,
	]);
}

// Of each row of finders: who, on which model and effort, the faults found and
// the findings rejected.
function findersIn(record: Setup, from?: Temporal.Instant) {
	return totalsOf(record, from).finders.map((row) => [
		row.foundBy,
		row.model,
		row.effort,
		row.faultsFound,
		row.findingsRejected,
	]);
}

// The two counts

test("a project with no finding has counts of 0, no rework and no rows", () => {
	const record = recordWithTaskHeld();

	const totals = totalsOf(record);

	assert.deepEqual(
		[
			totals.faultsCaught,
			totals.findingsRejected,
			totals.rework,
			totals.faultsBy,
			totals.finders,
		],
		[0, 0, NO_REWORK, [], []],
	);
});

test("a fault is a fault caught", () => {
	const record = recordWithFaultAtMinuteFive();

	assert.deepEqual(countsIn(record), [1, 0]);
});

test("a finding recorded as rejected is a finding rejected", () => {
	const record = recordWithTaskHeld();
	recordRejected(record);

	assert.deepEqual(countsIn(record), [0, 1]);
});

test("a fault rejected later is a finding rejected, and no fault caught", () => {
	const record = recordWithFaultAtMinuteFive();
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(countsIn(record), [0, 1]);
});

test("a withdrawn fault is in neither count and in no row", () => {
	const record = recordWithFaultAtMinuteFive();
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	const totals = totalsOf(record);

	assert.deepEqual(
		[countsIn(record), totals.faultsBy, totals.finders],
		[[0, 0], [], []],
	);
});

test("a withdrawn rejected finding is in neither count and in no row", () => {
	const record = recordWithTaskHeld();
	recordRejected(record);
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual([countsIn(record), totalsOf(record).finders], [[0, 0], []]);
});

test("the findings of two work items add up", () => {
	const record = recordWithFaultAtMinuteFive();
	recordFault(record, { item: "AP-2" });
	recordRejected(record, { item: "AP-2" });

	assert.deepEqual(countsIn(record), [2, 1]);
});

test("the findings of a done work item are counted", () => {
	const record = recordWithFaultAtMinuteFive();
	record.claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(countsIn(record), [1, 0]);
});

test("the findings of an archived work item are counted", () => {
	const record = recordWithTaskHeld();
	recordFault(record, { item: "AP-2" });
	record.archive.archiveWorkItem("AP-2", api);

	assert.deepEqual(countsIn(record), [1, 0]);
});

test("a fault recorded before the period is not counted in it", () => {
	const record = recordWithFaultAtMinuteFive();

	assert.deepEqual(countsIn(record, minute(10)), [0, 0]);
});

test("a fault recorded at the very start of the period is counted in it", () => {
	const record = recordWithTaskHeld();
	recordFaultAt(record, 10);

	assert.deepEqual(countsIn(record, minute(10)), [1, 0]);
});

test("a fault recorded before the period and rejected in it is in neither count of the period", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(12);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(countsIn(record, minute(10)), [0, 0]);
});

test("a fault recorded in the period and rejected later is a finding rejected of the period", () => {
	const record = recordWithTaskHeld();
	recordFaultAt(record, 11);
	record.atMinute(12);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(countsIn(record, minute(10)), [0, 1]);
});

test("another project's finding is in no figure of this one", () => {
	const record = recordWithTaskHeld();
	record.projects.create({ key: "XX", name: "Another project" }, api);
	const other = record.workItems.create(
		{ project: "XX", kind: "task", title: "Another task", description: "" },
		api,
	);
	recordFault(record, { item: other });

	assert.deepEqual(
		[countsIn(record), countsIn(record, undefined, "XX")],
		[
			[0, 0],
			[1, 0],
		],
	);
});

// Rework

test("the rework of a project with one reworked work item is that work item's rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);

	const { rework } = totalsOf(record);

	assert.deepEqual(
		[rework, rework.workingMs],
		[record.rework.getOfWorkItem("AP-1"), 2 * MINUTE],
	);
});

test("the rework of two work items reworked at the same moment adds their working times and totals their usage together", () => {
	const record = recordWithTaskHeld();
	record.claims.begin({ item: "AP-2", session: 2 });
	const tester = { ...TESTER, ...OPUS, claudeCodeSessionId: SECOND };
	recordFaultAt(record, 5);
	recordFault(record, { item: "AP-2" });
	record.atMinute(9);
	record.reports.take([
		request(1, 3, DEVELOPER),
		request(6, 8, DEVELOPER),
		request(1, 3, tester),
		request(6, 8, tester),
	]);

	assert.deepEqual(reworkIn(record), {
		requests: [
			[OPUS.model, "high", 1],
			[SONNET, "medium", 1],
		],
		minutes: 4,
	});
});

test("rework begun by a fault from before the period has only the requests and the working time of the period", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([
		request(1, 3, DEVELOPER),
		request(5, 6, DEVELOPER),
		request(6, 7, DEVELOPER),
		request(8, 9, DEVELOPER),
	]);

	assert.deepEqual(reworkIn(record, minute(7)), {
		requests: [[SONNET, "medium", 2]],
		minutes: 1,
	});
});

test("the totals of rework are in the order of their first requests", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([
		request(1, 2, DEVELOPER),
		request(2, 3, { ...TESTER, ...OPUS }),
		request(7, 8, { ...TESTER, ...OPUS }),
		request(6, 7, DEVELOPER),
	]);

	assert.deepEqual(reworkIn(record).requests, [
		[SONNET, "medium", 1],
		[OPUS.model, "high", 1],
	]);
});

test("totals of rework first asked at the same moment are ordered by model, then by effort", () => {
	const record = recordWithFaultAtMinuteFive();
	const explore = { ...EXPLORE, effort: "high" };
	record.atMinute(9);
	record.reports.take([
		request(1, 2, DEVELOPER),
		request(1, 2, explore),
		request(1, 2, { ...TESTER, ...OPUS }),
		request(6, 7, DEVELOPER),
		request(6, 7, explore),
		request(6, 7, { ...TESTER, ...OPUS }),
	]);

	assert.deepEqual(reworkIn(record).requests, [
		[OPUS.model, "high", 1],
		[SONNET, "high", 1],
		[SONNET, "medium", 1],
	]);
});

test("a withdrawn fault leaves no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(totalsOf(record).rework, NO_REWORK);
});

// Faults by whose work they were in

test("a fault of a side that names no run makes a row with no model", () => {
	const record = recordWithFaultAtMinuteFive();

	assert.deepEqual(totalsOf(record).faultsBy, [
		{
			countsAgainst: "developer",
			faultsCaught: 1,
			mixedFindings: 0,
			foundBy: [{ name: "reviewer", count: 1 }],
		},
	]);
});

test("a fault that names its run is in the row of the run's model and effort", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [request(1, 3, { ...DEVELOPER, ...OPUS })]);
	recordFaultAt(record, 5, { countsAgainstRun: DEVELOPER.subAgentId });

	assert.deepEqual(faultsByIn(record), [["developer", OPUS.model, "high", 1]]);
});

test("two faults against one name found by two names are one row, with the finders ordered by name", () => {
	const record = recordWithTaskHeld();
	recordFault(record, { foundBy: "tester" });
	recordFault(record);

	assert.deepEqual(
		totalsOf(record).faultsBy.map((row) => [row.faultsCaught, row.foundBy]),
		[
			[
				2,
				[
					{ name: "reviewer", count: 1 },
					{ name: "tester", count: 1 },
				],
			],
		],
	);
});

test("two faults found by one name are one entry of the row's finders", () => {
	const record = recordWithTaskHeld();
	recordFault(record);
	recordFault(record);

	assert.deepEqual(
		totalsOf(record).faultsBy.map((row) => row.foundBy),
		[[{ name: "reviewer", count: 2 }]],
	);
});

test("faults against one name on two models are two rows, ordered by model", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2, DEVELOPER),
		request(2, 3, { ...OTHER_DEVELOPER, ...OPUS }),
	]);
	recordFaultAt(record, 5, { countsAgainstRun: DEVELOPER.subAgentId });
	recordFault(record, { countsAgainstRun: OTHER_DEVELOPER.subAgentId });

	assert.deepEqual(faultsByIn(record), [
		["developer", OPUS.model, "high", 1],
		["developer", SONNET, "medium", 1],
	]);
});

test("faults against one name on one model at two efforts are two rows, ordered by effort", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2, DEVELOPER),
		request(2, 3, { ...OTHER_DEVELOPER, effort: "high" }),
	]);
	recordFaultAt(record, 5, { countsAgainstRun: DEVELOPER.subAgentId });
	recordFault(record, { countsAgainstRun: OTHER_DEVELOPER.subAgentId });

	assert.deepEqual(faultsByIn(record), [
		["developer", SONNET, "high", 1],
		["developer", SONNET, "medium", 1],
	]);
});

test("a fault against a main agent that used two models is in the row of the one with more tokens, and is mixed", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2),
		request(2, 3, { ...OPUS, ...MORE_TOKENS }),
	]);
	recordFaultAt(record, 5, { countsAgainst: "main" });

	assert.deepEqual(
		totalsOf(record).faultsBy.map((row) => [
			row.countsAgainst,
			row.model,
			row.mixedFindings,
		]),
		[["main", OPUS.model, 1]],
	);
});

test("a rejected finding is in no row of faults", () => {
	const record = recordWithTaskHeld();
	recordRejected(record);

	assert.deepEqual(totalsOf(record).faultsBy, []);
});

test("two names that differ by a capital letter are two rows of faults", () => {
	const record = recordWithTaskHeld();
	recordFault(record);
	recordFault(record, { countsAgainst: "Developer" });

	assert.deepEqual(faultsByIn(record), [
		["Developer", undefined, undefined, 1],
		["developer", undefined, undefined, 1],
	]);
});

test("the rows of faults are ordered by name, then with no model first, then with no effort first", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2, DEVELOPER),
		request(2, 3, { ...OTHER_DEVELOPER, effort: undefined }),
	]);
	recordFaultAt(record, 5, { countsAgainstRun: DEVELOPER.subAgentId });
	recordFault(record, { countsAgainstRun: OTHER_DEVELOPER.subAgentId });
	recordFault(record);
	recordFault(record, { countsAgainst: "Reviewer" });

	assert.deepEqual(faultsByIn(record), [
		["Reviewer", undefined, undefined, 1],
		["developer", undefined, undefined, 1],
		["developer", SONNET, undefined, 1],
		["developer", SONNET, "medium", 1],
	]);
});

test("a fault recorded before the period is in no row of faults of the period", () => {
	const record = recordWithFaultAtMinuteFive();
	recordFaultAt(record, 11, { countsAgainst: "main" });

	assert.deepEqual(faultsByIn(record, minute(10)), [
		["main", undefined, undefined, 1],
	]);
});

test("the faults of the rows add up to the faults caught", () => {
	const record = recordWithTaskHeld();
	recordFault(record);
	recordFault(record);
	recordFault(record, { countsAgainst: "main" });
	recordRejected(record);

	const { faultsBy, faultsCaught } = totalsOf(record);

	assert.deepEqual(
		[faultsBy.map((row) => row.faultsCaught), faultsCaught],
		[[2, 1], 3],
	);
});

// Finders

test("a fault makes a row of its finder, with one fault found", () => {
	const record = recordWithFaultAtMinuteFive();

	assert.deepEqual(totalsOf(record).finders, [
		{
			foundBy: "reviewer",
			faultsFound: 1,
			findingsRejected: 0,
			findingsForLater: 0,
			mixedFindings: 0,
		},
	]);
});

test("a rejected finding makes a row of its finder, with one finding rejected", () => {
	const record = recordWithTaskHeld();
	recordRejected(record);

	assert.deepEqual(totalsOf(record).finders, [
		{
			foundBy: "reviewer",
			faultsFound: 0,
			findingsRejected: 1,
			findingsForLater: 0,
			mixedFindings: 0,
		},
	]);
});

test("a finder that names its run is in the row of the run's model and effort", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [request(1, 3, { ...TESTER, ...OPUS })]);
	recordFaultAt(record, 5, {
		foundBy: "tester",
		foundByRun: TESTER.subAgentId,
	});

	assert.deepEqual(findersIn(record), [["tester", OPUS.model, "high", 1, 0]]);
});

test("the human as a finder is in a row with no model", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [request(1, 3)]);
	recordFaultAt(record, 5, { foundBy: "human" });

	assert.deepEqual(findersIn(record), [["human", undefined, undefined, 1, 0]]);
});

test("a main agent that used two models is a mixed finder, in the row of the one with more tokens", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2),
		request(2, 3, { ...OPUS, ...MORE_TOKENS }),
	]);
	recordFaultAt(record, 5, { foundBy: "main" });

	assert.deepEqual(
		totalsOf(record).finders.map((row) => [
			row.foundBy,
			row.model,
			row.mixedFindings,
		]),
		[["main", OPUS.model, 1]],
	);
});

test("one finder's name on two models is two rows, ordered by model", () => {
	const record = recordWithTaskHeld();
	const otherTester = { subAgentId: "test-2", subAgentType: "tester" };
	takeAtMinuteFour(record, [
		request(1, 2, TESTER),
		request(2, 3, { ...otherTester, ...OPUS }),
	]);
	recordFaultAt(record, 5, {
		foundBy: "tester",
		foundByRun: TESTER.subAgentId,
	});
	recordRejected(record, {
		foundBy: "tester",
		foundByRun: otherTester.subAgentId,
	});

	assert.deepEqual(findersIn(record), [
		["tester", OPUS.model, "high", 0, 1],
		["tester", SONNET, "medium", 1, 0],
	]);
});

test("two finders whose names differ by a capital letter are two rows", () => {
	const record = recordWithTaskHeld();
	recordFault(record);
	recordFault(record, { foundBy: "Reviewer" });

	assert.deepEqual(findersIn(record), [
		["Reviewer", undefined, undefined, 1, 0],
		["reviewer", undefined, undefined, 1, 0],
	]);
});

test("a finding recorded before the period is in no row of finders of the period", () => {
	const record = recordWithFaultAtMinuteFive();
	recordFaultAt(record, 11, { foundBy: "tester" });

	assert.deepEqual(findersIn(record, minute(10)), [
		["tester", undefined, undefined, 1, 0],
	]);
});

test("the faults found and the findings rejected of the rows add up to the two counts", () => {
	const record = recordWithTaskHeld();
	recordFault(record);
	recordFault(record, { foundBy: "tester" });
	recordRejected(record);
	recordRejected(record, { foundBy: "human" });

	const { finders } = totalsOf(record);

	assert.deepEqual(
		[
			finders.map((row) => [row.faultsFound, row.findingsRejected]),
			countsIn(record),
		],
		[
			[
				[0, 1],
				[1, 1],
				[1, 0],
			],
			[2, 2],
		],
	);
});

// Added after the check of the rules

test("a rejection and a withdrawal in the period name their findings by the numbers of the whole record", () => {
	const record = recordWithTaskHeld();
	recordFaultAt(record, 1);
	recordFaultAt(record, 6);
	recordFaultAt(record, 7);
	record.atMinute(8);
	record.findings.reject({ item: "AP-1", number: 2 }, sessionOne);
	record.findings.withdraw({ item: "AP-1", number: 3 }, sessionOne);

	assert.deepEqual(countsIn(record, minute(5)), [0, 1]);
});

test("a total of rework with no effort comes before one of its model with an effort", () => {
	const record = recordWithFaultAtMinuteFive();
	const explore = { ...EXPLORE, effort: undefined };
	record.atMinute(9);
	record.reports.take([
		request(1, 2, DEVELOPER),
		request(1, 2, explore),
		request(6, 7, DEVELOPER),
		request(6, 7, explore),
	]);

	assert.deepEqual(reworkIn(record).requests, [
		[SONNET, undefined, 1],
		[SONNET, "medium", 1],
	]);
});

test("the totals of rework of a period are in the order of their first requests in the period", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(13);
	record.reports.take([
		request(1, 2, DEVELOPER),
		request(2, 3, { ...TESTER, ...OPUS }),
		request(5, 6, { ...TESTER, ...OPUS }),
		request(9, 10, DEVELOPER),
		request(11, 12, { ...TESTER, ...OPUS }),
	]);

	assert.deepEqual(
		[reworkIn(record, minute(8)).requests, reworkIn(record).requests],
		[
			[
				[SONNET, "medium", 1],
				[OPUS.model, "high", 1],
			],
			[
				[OPUS.model, "high", 2],
				[SONNET, "medium", 1],
			],
		],
	);
});

test("a fault rejected later leaves no rework", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(totalsOf(record).rework, NO_REWORK);
});

test("the rework of a work item that was archived after it is counted", () => {
	const record = recordWithFaultAtMinuteFive();
	record.atMinute(9);
	record.reports.take([request(1, 3, DEVELOPER), request(6, 8, DEVELOPER)]);
	record.claims.begin({ item: "AP-2", session: 1 });
	record.archive.archiveWorkItem("AP-1", api);

	assert.deepEqual(reworkIn(record), {
		requests: [[SONNET, "medium", 1]],
		minutes: 2,
	});
});

test("the finders of a row of faults are ordered by the codes of their characters", () => {
	const record = recordWithTaskHeld();
	recordFault(record, { foundBy: "developer", countsAgainst: "main" });
	recordFault(record, { foundBy: "Reviewer", countsAgainst: "main" });

	assert.deepEqual(
		totalsOf(record).faultsBy.map((row) => row.foundBy),
		[
			[
				{ name: "Reviewer", count: 1 },
				{ name: "developer", count: 1 },
			],
		],
	);
});

test("a row of faults against main is ordered by its name, and not put first", () => {
	const record = recordWithTaskHeld();
	recordFault(record, { countsAgainst: "main" });
	recordFault(record);

	assert.deepEqual(faultsByIn(record), [
		["developer", undefined, undefined, 1],
		["main", undefined, undefined, 1],
	]);
});

test("a fault against main recorded in the period has its model, though the usage that chooses it was made before", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [request(1, 3)]);
	recordFaultAt(record, 11, { countsAgainst: "main" });

	assert.deepEqual(faultsByIn(record, minute(10)), [
		["main", SONNET, "medium", 1],
	]);
});

test("a mixed finder of a rejected finding is counted as mixed", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [
		request(1, 2),
		request(2, 3, { ...OPUS, ...MORE_TOKENS }),
	]);
	record.atMinute(5);
	recordRejected(record, { foundBy: "main" });

	assert.deepEqual(
		totalsOf(record).finders.map((row) => [
			row.foundBy,
			row.findingsRejected,
			row.mixedFindings,
		]),
		[["main", 1, 1]],
	);
});

test("a row of the finder main is ordered by its name, after human", () => {
	const record = recordWithTaskHeld();
	recordFault(record, { foundBy: "main" });
	recordFault(record, { foundBy: "human" });

	assert.deepEqual(
		findersIn(record).map(([foundBy]) => foundBy),
		["human", "main"],
	);
});

test("a finding by main recorded in the period has its model, though the usage that chooses it was made before", () => {
	const record = recordWithTaskHeld();
	takeAtMinuteFour(record, [request(1, 3)]);
	recordFaultAt(record, 11, { foundBy: "main" });

	assert.deepEqual(findersIn(record, minute(10)), [
		["main", SONNET, "medium", 1, 0],
	]);
});
