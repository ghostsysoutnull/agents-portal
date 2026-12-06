import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const THIRD = "33333333-3333-4333-8333-333333333333";

const MINUTE = 60_000;

// A Friday. Its week starts on Monday 2026-11-30, the next on 2026-12-07 and
// the one after on 2026-12-14.
const FRIDAY_NOON = "2026-12-04T12:00:00Z";
const FIRST_WEEK = "2026-11-30T00:00:00Z";
const SECOND_WEEK = "2026-12-07T00:00:00Z";
const THIRD_WEEK = "2026-12-14T00:00:00Z";

// What one request of `request` spends.
const ONE_REQUEST = {
	inputTokens: 10,
	outputTokens: 20,
	cacheReadTokens: 30,
	cacheCreationTokens: 40,
	costUsd: 0.25,
};

const NOTHING = {
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 0,
	workingMs: 0,
	waitingMs: 0,
	defectsFound: 0,
	faultsCaught: 0,
};

type Setup = PortalRecord & {
	// Moves the clock to a moment, given as its text.
	readonly at: (moment: string) => void;
};

// The project AP, created at a moment, on a Friday noon unless a test says
// otherwise, with no session and no work item. The clock is in the time zone
// given, or has none.
function recordCreatedAt(createdAt = FRIDAY_NOON, timeZone?: string): Setup {
	let now = Temporal.Instant.from(createdAt);
	const clock = {
		now: () => now,
		...(timeZone === undefined ? {} : { timeZone }),
	};
	const record = assembleRecord(new DatabaseSync(":memory:"), clock);
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	return {
		...record,
		at: (moment) => {
			now = Temporal.Instant.from(moment);
		},
	};
}

// A session of a project takes the lead at the clock's time. The first of a
// project is its session 1.
function lead(record: Setup, claudeCodeSessionId = FIRST, project = "AP") {
	record.sessions.open({
		project,
		agent: "Claude Code",
		claudeCodeSessionId,
	});
}

// A model request made at a moment, after so many minutes under way: 100
// tokens on Sonnet at medium effort.
function request(
	madeAt: string,
	minutes: number,
	claudeCodeSessionId = FIRST,
): Extract<Report, { kind: "model-request" }> {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: Temporal.Instant.from(madeAt),
		model: "claude-sonnet-5-5",
		effort: "medium",
		...ONE_REQUEST,
		durationMs: minutes * MINUTE,
	};
}

// A session takes the lead at a moment and its request, made at that moment
// with nothing under way, arrives at once.
function requestAt(record: Setup, moment: string, session = FIRST): void {
	record.at(moment);
	lead(record, session);
	record.reports.take([request(moment, 0, session)]);
}

// A new work item, created at the clock's time.
function create(record: Setup, kind: WorkItemKind, project = "AP"): string {
	return record.workItems.create(
		{ project, kind, title: `A ${kind}`, description: "" },
		api,
	);
}

// A fault on a work item, recorded at the clock's time.
function recordFault(record: Setup, item: string): void {
	record.findings.record(
		{
			item,
			foundBy: "reviewer",
			countsAgainst: "developer",
			text: "A held claim is not refused.",
		},
		api,
	);
}

function totalsOf(record: Setup, from?: string, project = "AP") {
	return record.totals.getOf(
		project,
		from === undefined ? undefined : Temporal.Instant.from(from),
	);
}

// The entries, each with its start as a text.
function weeksIn(record: Setup, from?: string, project = "AP") {
	return totalsOf(record, from, project).weeks.map((week) => ({
		...week,
		startsAt: week.startsAt.toString(),
	}));
}

function startsIn(record: Setup, from?: string, project = "AP"): string[] {
	return weeksIn(record, from, project).map((week) => week.startsAt);
}

// One figure of each entry.
function figureIn(
	record: Setup,
	figure: keyof typeof NOTHING,
	from?: string,
): number[] {
	return weeksIn(record, from).map((week) => week[figure]);
}

test("a project with nothing has one entry, the week it was created in, with every figure at 0", () => {
	const record = recordCreatedAt();

	assert.deepEqual(weeksIn(record), [{ startsAt: FIRST_WEEK, ...NOTHING }]);
});

test("a request's tokens, money and working time are in the entry of the week it was made in", () => {
	const record = recordCreatedAt();
	lead(record);
	record.at("2026-12-04T13:00:00Z");
	record.reports.take([request("2026-12-04T13:00:00Z", 1)]);

	assert.deepEqual(weeksIn(record), [
		{ startsAt: FIRST_WEEK, ...NOTHING, ...ONE_REQUEST, workingMs: MINUTE },
	]);
});

test("requests in a first and a third week make three entries, the middle one with every figure at 0", () => {
	const record = recordCreatedAt();
	requestAt(record, "2026-12-04T13:00:00Z");
	requestAt(record, "2026-12-15T10:00:00Z", SECOND);

	assert.deepEqual(weeksIn(record), [
		{ startsAt: FIRST_WEEK, ...NOTHING, ...ONE_REQUEST },
		{ startsAt: SECOND_WEEK, ...NOTHING },
		{ startsAt: THIRD_WEEK, ...NOTHING, ...ONE_REQUEST },
	]);
});

test("a project whose first request is made in the week after its creation has a first entry with every figure at 0", () => {
	const record = recordCreatedAt();
	requestAt(record, "2026-12-08T10:00:00Z");

	assert.deepEqual(weeksIn(record), [
		{ startsAt: FIRST_WEEK, ...NOTHING },
		{ startsAt: SECOND_WEEK, ...NOTHING, ...ONE_REQUEST },
	]);
});

test("a request made at the very start of a week is in that week", () => {
	const record = recordCreatedAt();
	requestAt(record, SECOND_WEEK);

	assert.deepEqual(figureIn(record, "costUsd"), [0, 0.25]);
});

test("a defect created and a fault recorded at the very start of a week are in that week", () => {
	const record = recordCreatedAt();
	record.at(SECOND_WEEK);
	const defect = create(record, "defect");
	recordFault(record, defect);

	assert.deepEqual(
		[figureIn(record, "defectsFound"), figureIn(record, "faultsCaught")],
		[
			[0, 1],
			[0, 1],
		],
	);
});

test("with a clock in Sao Paulo the weeks start at 03:00 UTC on Monday, and a request made before that is in the week before", () => {
	const record = recordCreatedAt(FRIDAY_NOON, "America/Sao_Paulo");
	requestAt(record, "2026-12-07T01:00:00Z");
	record.at("2026-12-07T04:00:00Z");

	assert.deepEqual(
		[startsIn(record), figureIn(record, "costUsd")],
		[
			["2026-11-30T03:00:00Z", "2026-12-07T03:00:00Z"],
			[0.25, 0],
		],
	);
});

test("with a clock in Lisbon the week in which summer time ends is an hour longer", () => {
	const record = recordCreatedAt("2026-10-20T12:00:00Z", "Europe/Lisbon");
	record.at("2026-10-27T12:00:00Z");

	assert.deepEqual(startsIn(record), [
		"2026-10-18T23:00:00Z",
		"2026-10-26T00:00:00Z",
	]);
});

test("a request under way across the start of a week has its working time cut there, and its tokens in the week it was made in", () => {
	const record = recordCreatedAt();
	record.at("2026-12-06T23:40:00Z");
	lead(record);
	record.at("2026-12-07T00:10:00Z");
	record.reports.take([request("2026-12-07T00:10:00Z", 20)]);

	assert.deepEqual(
		[figureIn(record, "workingMs"), figureIn(record, "costUsd")],
		[
			[10 * MINUTE, 10 * MINUTE],
			[0, 0.25],
		],
	);
});

test("a claim across the start of a week has its waiting cut there", () => {
	const record = recordCreatedAt();
	const task = create(record, "task");
	record.at("2026-12-06T23:30:00Z");
	lead(record);
	record.at("2026-12-06T23:40:00Z");
	record.claims.begin({ item: task, session: 1 });
	record.at("2026-12-06T23:50:00Z");
	record.reports.take([request("2026-12-06T23:50:00Z", 5)]);
	record.at("2026-12-07T00:15:00Z");
	record.reports.take([request("2026-12-07T00:15:00Z", 5)]);

	assert.deepEqual(
		[figureIn(record, "waitingMs"), figureIn(record, "workingMs")],
		[
			[15 * MINUTE, 10 * MINUTE],
			[5 * MINUTE, 5 * MINUTE],
		],
	);
});

test("the working times of two sessions at work in one week are added", () => {
	const record = recordCreatedAt();
	lead(record);
	lead(record, SECOND);
	record.at("2026-12-04T12:10:00Z");
	record.reports.take([
		request("2026-12-04T12:10:00Z", 10),
		request("2026-12-04T12:10:00Z", 5, SECOND),
	]);

	assert.deepEqual(figureIn(record, "workingMs"), [15 * MINUTE]);
});

test("defects are in the week they were created in, a task changed into a defect too, and an archived defect in none", () => {
	const record = recordCreatedAt();
	create(record, "defect");
	const task = create(record, "task");
	record.at("2026-12-08T10:00:00Z");
	create(record, "defect");
	const archived = create(record, "defect");
	record.archive.archiveWorkItem(archived, api);
	record.workItems.edit({ item: task, kind: "defect" }, api);

	assert.deepEqual(figureIn(record, "defectsFound"), [2, 1]);
});

test("faults are in the week they were recorded in, and a rejected finding and a withdrawn one in none", () => {
	const record = recordCreatedAt();
	const task = create(record, "task");
	recordFault(record, task);
	record.at("2026-12-08T10:00:00Z");
	recordFault(record, task);
	recordFault(record, task);
	recordFault(record, task);
	record.findings.reject({ item: task, number: 3 }, api);
	record.findings.withdraw({ item: task, number: 4 }, api);

	assert.deepEqual(figureIn(record, "faultsCaught"), [1, 1]);
});

test("a period that starts in the middle of a week has that week's Monday as its first entry, with nothing from before the period, and lists no earlier week", () => {
	const record = recordCreatedAt();
	requestAt(record, "2026-12-07T10:00:00Z");
	requestAt(record, "2026-12-09T10:00:00Z", SECOND);
	requestAt(record, "2026-12-15T10:00:00Z", THIRD);
	const tuesday = "2026-12-08T00:00:00Z";

	assert.deepEqual(
		[startsIn(record, tuesday), figureIn(record, "costUsd", tuesday)],
		[
			[SECOND_WEEK, THIRD_WEEK],
			[0.25, 0.25],
		],
	);
});

test("a request dated after the answer, in a later week, is in the last entry, and no later week is listed", () => {
	const record = recordCreatedAt();
	record.at("2026-12-08T10:00:00Z");
	lead(record);
	record.reports.take([request("2026-12-16T10:00:00Z", 1)]);

	assert.deepEqual(
		[
			startsIn(record),
			figureIn(record, "costUsd"),
			figureIn(record, "workingMs"),
		],
		[
			[FIRST_WEEK, SECOND_WEEK],
			[0, 0.25],
			[0, MINUTE],
		],
	);
});

// In each of three weeks a new session claims a new defect, waits, makes a
// request and has a fault recorded on its defect.
function recordWithThreeWeeksOfWork(): Setup {
	const record = recordCreatedAt();
	const weeks = [
		{ day: "2026-12-04", session: FIRST },
		{ day: "2026-12-08", session: SECOND },
		{ day: "2026-12-15", session: THIRD },
	];
	for (const [index, { day, session }] of weeks.entries()) {
		record.at(`${day}T13:00:00Z`);
		lead(record, session);
		const defect = create(record, "defect");
		record.claims.begin({ item: defect, session: index + 1 });
		record.at(`${day}T13:20:00Z`);
		record.reports.take([
			request(`${day}T13:20:00Z`, 5 * (index + 1), session),
		]);
		recordFault(record, defect);
	}
	return record;
}

function sum(numbers: readonly number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}

test("over three weeks of work the entries add up to the headline, figure by figure", () => {
	const record = recordWithThreeWeeksOfWork();

	const { weeks, usage, time, defectsFound, faultsCaught } = totalsOf(record);
	const added = (figure: keyof typeof NOTHING) =>
		sum(weeks.map((week) => week[figure]));

	assert.deepEqual(
		{
			entries: weeks.length,
			inputTokens: added("inputTokens"),
			outputTokens: added("outputTokens"),
			cacheReadTokens: added("cacheReadTokens"),
			cacheCreationTokens: added("cacheCreationTokens"),
			costUsd: added("costUsd"),
			workingMs: added("workingMs"),
			waitingMs: added("waitingMs"),
			defectsFound: added("defectsFound"),
			faultsCaught: added("faultsCaught"),
		},
		{
			entries: 3,
			inputTokens: sum(usage.map((total) => total.inputTokens)),
			outputTokens: sum(usage.map((total) => total.outputTokens)),
			cacheReadTokens: sum(usage.map((total) => total.cacheReadTokens)),
			cacheCreationTokens: sum(usage.map((total) => total.cacheCreationTokens)),
			costUsd: sum(usage.map((total) => total.costUsd)),
			workingMs: time.workingMs,
			waitingMs: time.waitingMs,
			defectsFound,
			faultsCaught,
		},
	);
});

test("three weeks of work have a request, working time, waiting, a defect and a fault in each entry", () => {
	const record = recordWithThreeWeeksOfWork();

	assert.deepEqual(
		weeksIn(record).map((week) => [
			week.costUsd,
			week.workingMs,
			week.waitingMs,
			week.defectsFound,
			week.faultsCaught,
		]),
		[
			[0.25, 5 * MINUTE, 15 * MINUTE, 1, 1],
			[0.25, 10 * MINUTE, 10 * MINUTE, 1, 1],
			[0.25, 15 * MINUTE, 5 * MINUTE, 1, 1],
		],
	);
});

test("another project's requests and defects are in no entry of this one, and its own weeks start with the week it was created in", () => {
	const record = recordCreatedAt();
	record.at("2026-12-08T10:00:00Z");
	record.projects.create({ key: "XX", name: "Another project" }, api);
	lead(record, THIRD, "XX");
	record.reports.take([request("2026-12-08T10:00:00Z", 0, THIRD)]);
	create(record, "defect", "XX");

	assert.deepEqual(
		[weeksIn(record), weeksIn(record, undefined, "XX")],
		[
			[
				{ startsAt: FIRST_WEEK, ...NOTHING },
				{ startsAt: SECOND_WEEK, ...NOTHING },
			],
			[{ startsAt: SECOND_WEEK, ...NOTHING, ...ONE_REQUEST, defectsFound: 1 }],
		],
	);
});

// Added after the check of the rules

test("a period that starts before the project was created lists no week from before the project's first", () => {
	const record = recordCreatedAt();
	requestAt(record, "2026-12-08T10:00:00Z");

	assert.deepEqual(startsIn(record, "2026-11-20T00:00:00Z"), [
		FIRST_WEEK,
		SECOND_WEEK,
	]);
});

test("the first week of a period has only the working time and the waiting from the start of the period on", () => {
	const record = recordCreatedAt();
	const task = create(record, "task");
	record.at("2026-12-07T23:30:00Z");
	lead(record);
	record.at("2026-12-07T23:40:00Z");
	record.claims.begin({ item: task, session: 1 });
	record.at("2026-12-08T00:05:00Z");
	record.reports.take([request("2026-12-08T00:05:00Z", 15)]);
	record.at("2026-12-08T00:15:00Z");
	const tuesday = "2026-12-08T00:00:00Z";

	assert.deepEqual(
		[
			figureIn(record, "workingMs", tuesday),
			figureIn(record, "waitingMs", tuesday),
		],
		[[5 * MINUTE], [10 * MINUTE]],
	);
});

test("the first week of a period has no defect created and no fault recorded before the start of the period", () => {
	const record = recordCreatedAt();
	record.at("2026-12-07T10:00:00Z");
	recordFault(record, create(record, "defect"));
	record.at("2026-12-09T10:00:00Z");
	recordFault(record, create(record, "defect"));
	const tuesday = "2026-12-08T00:00:00Z";

	assert.deepEqual(
		[
			figureIn(record, "defectsFound", tuesday),
			figureIn(record, "faultsCaught", tuesday),
		],
		[[1], [1]],
	);
});

test("a sub-agent's request is in the week it was made in", () => {
	const record = recordCreatedAt();
	record.at("2026-12-08T10:00:00Z");
	lead(record);
	record.reports.take([
		{
			...request("2026-12-08T10:00:00Z", 0),
			subAgentId: "developer-1",
			subAgentType: "developer",
		},
	]);

	assert.deepEqual(figureIn(record, "costUsd"), [0, 0.25]);
});

test("what was spent on a work item that was archived after it stays in its week", () => {
	const record = recordCreatedAt();
	const task = create(record, "task");
	const other = create(record, "task");
	lead(record);
	record.claims.begin({ item: task, session: 1 });
	record.at("2026-12-04T12:10:00Z");
	record.reports.take([request("2026-12-04T12:10:00Z", 5)]);
	record.claims.begin({ item: other, session: 1 });
	record.archive.archiveWorkItem(task, api);

	assert.deepEqual(
		[figureIn(record, "costUsd"), figureIn(record, "workingMs")],
		[[0.25], [5 * MINUTE]],
	);
});

// Added after the review of the code

test("a claim in a week in which its session has no work has its waiting there", () => {
	const record = recordCreatedAt();
	const task = create(record, "task");
	record.at("2026-12-06T23:30:00Z");
	lead(record);
	record.at("2026-12-06T23:40:00Z");
	record.claims.begin({ item: task, session: 1 });
	record.at("2026-12-06T23:50:00Z");
	record.reports.take([request("2026-12-06T23:50:00Z", 5)]);
	record.at("2026-12-07T00:10:00Z");

	assert.deepEqual(
		[figureIn(record, "waitingMs"), figureIn(record, "workingMs")],
		[
			[15 * MINUTE, 10 * MINUTE],
			[5 * MINUTE, 0],
		],
	);
});

test("a sub-agent's work in a week in which the main agent has none is cut at the session's lead, as the headline cuts it", () => {
	const record = recordCreatedAt();
	lead(record);
	const subAgent = { subAgentId: "developer-1", subAgentType: "developer" };
	const second = 1000;
	record.at("2026-12-08T10:00:10Z");
	record.reports.take([
		{
			...request("2026-12-08T10:00:10Z", 0),
			...subAgent,
			durationMs: 5 * second,
		},
	]);
	record.at("2026-12-08T10:00:20Z");
	record.reports.take([
		{
			...request("2026-12-08T10:00:20Z", 0),
			...subAgent,
			durationMs: 20 * second,
		},
	]);

	assert.deepEqual(
		[figureIn(record, "workingMs"), totalsOf(record).time.workingMs],
		[[0, 20 * second], 20 * second],
	);
});
