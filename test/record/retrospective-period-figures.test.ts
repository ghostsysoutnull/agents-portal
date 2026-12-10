import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { EventLog } from "../../src/record/event-log.ts";
import type { Report } from "../../src/record/reports.ts";
import { RetrospectivePeriods } from "../../src/record/retrospective-periods.ts";
import { readingsOf } from "./readings-of.ts";

// The rules are in docs/design/retrospective.md, "The work after each
// retrospective: the address and the table (AP-251)". These are the cases
// beside the lead's tests in retrospective-periods.test.ts.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const MINUTE = 60_000;

type Setup = PortalRecord & {
	readonly log: EventLog;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

type ModelRequest = Extract<Report, { kind: "model-request" }>;

// The project AP, with the sessions 1 and 2 opened by the Claude Code
// sessions FIRST and SECOND. The clock stands at noon until it is moved.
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
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function createTask(record: PortalRecord): string {
	return record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
}

// Session 2 claims and finishes a new task.
function finishTask(record: PortalRecord): string {
	const item = createTask(record);
	record.claims.begin({ item, session: 2 });
	record.claims.finish({ item, session: 2 });
	return item;
}

// Session 2 claims a new task at the minute, reports a model request of
// $0.25 that was under way the two minutes before the next, and finishes it.
function finishTaskWithUsage(record: Setup, minute: number): string {
	const item = createTask(record);
	record.atMinute(minute);
	record.claims.begin({ item, session: 2 });
	record.atMinute(minute + 5);
	record.reports.take([modelRequest(SECOND, minute + 1, minute + 3)]);
	record.claims.finish({ item, session: 2 });
	return item;
}

// A model request of Sonnet, costing $0.25, under way from one minute after
// noon to another.
function modelRequest(
	claudeCodeSessionId: string,
	from: number,
	to: number,
): ModelRequest {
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
	};
}

// Session 1 starts a retrospective. Answers its work item.
function startRetrospective(record: PortalRecord): string {
	return record.retrospectives.start({ project: "AP", session: 1 })
		.retrospective.item;
}

// Session 1 starts a retrospective and finishes its work item.
function closeRetrospective(record: PortalRecord): string {
	const item = startRetrospective(record);
	record.claims.finish({ item, session: 1 });
	return item;
}

// Session 1 claims a new task, and so lets go of what it held.
function letGo(record: PortalRecord): void {
	record.claims.begin({ item: createTask(record), session: 1 });
}

function periodsOf(record: PortalRecord) {
	return record.retrospectivePeriods.getOf("AP");
}

test("with usage on some work items of an entry, the money and the time are the sums of those alone", () => {
	const record = recordWithSessions();
	finishTaskWithUsage(record, 1);
	finishTask(record);
	finishTaskWithUsage(record, 10);
	closeRetrospective(record);

	const [before] = periodsOf(record);

	assert.equal(before?.workItems, 3);
	assert.equal(before?.withUsage, 2);
	assert.equal(before?.costUsd, 0.5);
	assert.equal(before?.workingMs, 4 * MINUTE);
});

test("a retrospective's own work item with usage has its money and working time", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	const { item } = record.retrospectives.start({
		project: "AP",
		session: 1,
	}).retrospective;
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 5)]);
	record.claims.finish({ item, session: 1 });

	const retrospective = periodsOf(record)[1]?.retrospective;

	assert.equal(retrospective?.costUsd, 0.25);
	assert.equal(retrospective?.workingMs, 3 * MINUTE);
});

test("a retrospective's own work item with no usage has neither money nor working time", () => {
	const record = recordWithSessions();
	closeRetrospective(record);

	const retrospective = periodsOf(record)[1]?.retrospective;

	assert.ok(retrospective !== undefined);
	assert.equal("costUsd" in retrospective, false);
	assert.equal("workingMs" in retrospective, false);
});

// Done work is not archived: the retrospective archived is one under way.
test("an archived retrospective is still a mark between two entries", () => {
	const record = recordWithSessions();
	finishTask(record);
	const own = startRetrospective(record);
	finishTask(record);
	finishTask(record);
	letGo(record);
	record.archive.archiveWorkItem(own, api);

	const periods = periodsOf(record);

	assert.deepEqual(
		periods.map(({ workItems }) => workItems),
		[1, 2],
	);
	assert.equal(periods[1]?.retrospective?.item, own);
});

test("a retrospective brought back is still the same mark", () => {
	const record = recordWithSessions();
	finishTask(record);
	const own = startRetrospective(record);
	finishTask(record);
	letGo(record);
	record.archive.archiveWorkItem(own, api);
	record.archive.restoreWorkItem(own, api);

	assert.deepEqual(
		periodsOf(record).map(({ workItems }) => workItems),
		[1, 1],
	);
});

test("a finding for later is no fault of the human, nor once it is rejected", () => {
	const record = recordWithSessions();
	const later = createTask(record);
	const item = createTask(record);
	record.claims.begin({ item, session: 2 });
	const { number } = record.findings.record(
		{ item, foundBy: "human", text: "Later.", forLater: later },
		api,
	);
	record.findings.reject({ item, number }, api);
	record.claims.finish({ item, session: 2 });
	closeRetrospective(record);

	const [before] = periodsOf(record);

	assert.equal(before?.faultsCaught, 0);
	assert.equal(before?.faultsByHuman, 0);
});

test("the human is named word for word: a finder named Human is not the human", () => {
	const record = recordWithSessions();
	const item = createTask(record);
	record.claims.begin({ item, session: 2 });
	record.findings.record(
		{ item, foundBy: "Human", text: "A fault.", countsAgainst: "main" },
		api,
	);
	record.claims.finish({ item, session: 2 });
	closeRetrospective(record);

	const [before] = periodsOf(record);

	assert.equal(before?.faultsCaught, 1);
	assert.equal(before?.faultsByHuman, 0);
});

test("a defect is counted once, however many work items of its entry there are", () => {
	const record = recordWithSessions();
	const cause = finishTask(record);
	finishTask(record);
	const defect = record.workItems.create(
		{ project: "AP", kind: "defect", title: "A defect", description: "" },
		api,
	);
	record.claims.begin({ item: defect, session: 2 });
	record.claims.finish({ item: defect, session: 2, cause });
	closeRetrospective(record);

	const [before] = periodsOf(record);

	assert.equal(before?.workItems, 3);
	assert.equal(before?.defectsCaused, 1);
});

test("a defect caused by a retrospective's own work item counts in no entry", () => {
	const record = recordWithSessions();
	finishTask(record);
	const own = closeRetrospective(record);
	const defect = record.workItems.create(
		{ project: "AP", kind: "defect", title: "A defect", description: "" },
		api,
	);
	record.claims.begin({ item: defect, session: 2 });
	record.claims.finish({ item: defect, session: 2, cause: own });

	const periods = periodsOf(record);

	assert.deepEqual(
		periods.map(({ defectsCaused }) => defectsCaused),
		[0, 0],
	);
	assert.deepEqual(
		periods.map(({ workItems }) => workItems),
		[1, 1],
	);
});

test("another project with retrospectives and work of its own has its own periods, and AP's do not change", () => {
	const record = recordWithSessions();
	finishTask(record);
	closeRetrospective(record);
	finishTask(record);
	const ours = periodsOf(record);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	for (let count = 0; count < 2; count++) {
		finishTaskOfXY(record);
	}
	const { item } = record.retrospectives.start({
		project: "XY",
		session: 1,
	}).retrospective;
	record.claims.finish({ item, session: 1 });
	finishTaskOfXY(record);

	const theirs = record.retrospectivePeriods.getOf("XY");

	assert.deepEqual(
		theirs.map(({ workItems }) => workItems),
		[2, 1],
	);
	assert.equal(theirs[1]?.retrospective?.item, item);
	assert.deepEqual(periodsOf(record), ours);
});

// Session 1 of XY claims and finishes a new task of XY.
function finishTaskOfXY(record: PortalRecord): void {
	const item = record.workItems.create(
		{ project: "XY", kind: "task", title: "A task of XY", description: "" },
		api,
	);
	record.claims.begin({ item, session: 1 });
	record.claims.finish({ item, session: 1 });
}

// How often one answer reads the runs of the project's work, with so many
// retrospectives, each after a task. The work items' figures read them.
function runReadsWith(retrospectives: number): number {
	const record = recordWithSessions();
	for (let count = 0; count < retrospectives; count++) {
		finishTask(record);
		closeRetrospective(record);
	}
	const readings = readingsOf(record.log);
	const readWork = readings.readWork.bind(readings);
	let reads = 0;
	readings.readWork = (project) => {
		const { events, claims, runs } = readWork(project);
		return {
			events,
			claims,
			get runs() {
				reads += 1;
				return runs;
			},
		};
	};
	new RetrospectivePeriods(record.projects, readings).getOf("AP");
	return reads;
}

test("the work items' figures are worked out once for all entries, whatever the number of retrospectives", () => {
	assert.equal(runReadsWith(3), runReadsWith(1));
});

// The reads of one answer with so many retrospectives, each after a task.
function readsWith(retrospectives: number): number {
	const record = recordWithSessions();
	for (let count = 0; count < retrospectives; count++) {
		finishTask(record);
		closeRetrospective(record);
	}
	// The project readings keep what they read: the first answer fills them.
	periodsOf(record);
	return readsOf(record.log, () => periodsOf(record));
}

function readsOf(log: EventLog, call: () => unknown): number {
	const getEvents = log.getEvents.bind(log);
	let reads = 0;
	log.getEvents = (project) => {
		reads += 1;
		return getEvents(project);
	};
	call();
	log.getEvents = getEvents;
	return reads;
}

test("the log is read no more often for three retrospectives than for one", () => {
	assert.equal(readsWith(3), readsWith(1));
});
