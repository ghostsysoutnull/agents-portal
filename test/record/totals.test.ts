import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

const SONNET = "claude-sonnet-5-5";
const OPUS = "claude-opus-5-5";
const HAIKU = "claude-haiku-5-5";

const MINUTE = 60_000;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

type ModelRequest = Extract<Report, { kind: "model-request" }>;

// The project AP has no work item, and the sessions 1 and 2, opened at noon by
// the Claude Code sessions FIRST and SECOND.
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

function minute(minutes: number): Temporal.Instant {
	return noon.add({ minutes });
}

// A new work item of AP, created at the minute the clock stands at.
function create(record: Setup, kind: WorkItemKind): string {
	return record.workItems.create(
		{ project: "AP", kind, title: `A ${kind}`, description: "" },
		api,
	);
}

// A model request of 100 tokens on Sonnet at medium effort, under way from one
// minute after noon to another.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function modelRequest(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	more: Partial<ModelRequest> = {},
): ModelRequest {
	return {
		kind: "model-request",
		claudeCodeSessionId,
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

type Work = {
	readonly item: string;
	readonly from: number;
	readonly to: number;
	readonly reports?: readonly Report[];
	// For a defect: the work item that caused it.
	readonly cause?: string;
};

// Session 1 claims the work item at one minute after noon. At another its
// reports arrive and it marks the work item done.
function finishWork(record: Setup, { item, from, to, reports, cause }: Work) {
	claimWork(record, { item, from, to, reports });
	record.claims.finish({
		item,
		session: 1,
		...(cause === undefined ? {} : { cause }),
	});
}

// As above, and the work item stays claimed.
function claimWork(record: Setup, { item, from, to, reports = [] }: Work) {
	record.atMinute(from);
	record.claims.begin({ item, session: 1 });
	record.atMinute(to);
	record.reports.take(reports);
}

function call(session: number, inputBytes: number, resultBytes: number) {
	return { project: "AP", session, tool: "claim", inputBytes, resultBytes };
}

function textOf(time: Temporal.Instant | undefined): string | undefined {
	return time?.toString();
}

// Of each row: its kind, model, effort, and how many work items it covers.
function rowsIn(record: Setup, from?: Temporal.Instant) {
	return record.totals
		.getOf("AP", from)
		.rows.map((row) => [row.kind, row.model, row.effort, row.itemsDone]);
}

test("the totals of everything have no start and end now", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	const totals = record.totals.getOf("AP");

	assert.deepEqual(
		["from" in totals, textOf(totals.to)],
		[false, "2026-12-04T12:10:00Z"],
	);
});

test("the totals of a period start where the period does", () => {
	const record = recordWithSessions();
	record.atMinute(10);

	const totals = record.totals.getOf("AP", minute(5));

	assert.equal(textOf(totals.from), "2026-12-04T12:05:00Z");
});

test("the totals of a project that does not exist are refused", () => {
	const record = recordWithSessions();

	assert.throws(() => record.totals.getOf("XX"), UnknownProjectError);
});

test("a project where nothing happened has totals of nothing", () => {
	const record = recordWithSessions();

	const { to: _to, weeks, ...rest } = record.totals.getOf("AP");
	// A Temporal.Instant is compared by its text, which deepEqual does not.
	const totals = {
		...rest,
		weeks: weeks.map((week) => ({
			...week,
			startsAt: week.startsAt.toString(),
		})),
	};

	assert.deepEqual(totals, {
		usage: [],
		unassigned: [],
		time: {
			workingMs: 0,
			waitingMs: 0,
			unassignedWorkingMs: 0,
			defectWorkingMs: 0,
		},
		itemsDone: 0,
		defectsFound: 0,
		defectsWorkedOn: 0,
		overhead: { calls: 0, inputBytes: 0, resultBytes: 0, estimatedTokens: 0 },
		faultsCaught: 0,
		findingsRejected: 0,
		rework: { usage: [], workingMs: 0 },
		rows: [],
		agents: [],
		defects: [],
		faultsBy: [],
		finders: [],
		faultsByItem: [],
		weeks: [
			{
				startsAt: "2026-11-30T00:00:00Z",
				inputTokens: 0,
				outputTokens: 0,
				cacheReadTokens: 0,
				cacheCreationTokens: 0,
				costUsd: 0,
				workingMs: 0,
				waitingMs: 0,
				defectsFound: 0,
				faultsCaught: 0,
			},
		],
	});
});

test("the usage is the totals by model and effort of every session's requests", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([
		modelRequest(FIRST, 2, 6),
		modelRequest(SECOND, 2, 6),
		modelRequest(SECOND, 7, 8, { model: OPUS, effort: "high" }),
	]);

	const { usage } = record.totals.getOf("AP");

	assert.deepEqual(
		usage.map((total) => [total.model, total.effort, total.requests]),
		[
			[SONNET, "medium", 2],
			[OPUS, "high", 1],
		],
	);
});

test("a request made before the period is not in its usage", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 4)]);

	const { usage } = record.totals.getOf("AP", minute(5));

	assert.deepEqual(usage, []);
});

test("a request made at the very start of the period is in its usage", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 5)]);

	const { usage } = record.totals.getOf("AP", minute(5));

	assert.deepEqual(
		usage.map((total) => total.requests),
		[1],
	);
});

test("the unassigned usage is the part that belongs to no work item", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	claimWork(record, {
		item,
		from: 5,
		to: 10,
		reports: [modelRequest(FIRST, 2, 4), modelRequest(FIRST, 6, 8)],
	});

	const { usage, unassigned } = record.totals.getOf("AP");

	assert.deepEqual(
		[usage, unassigned].map((totals) => totals.map((total) => total.requests)),
		[[2], [1]],
	);
});

test("the working time is each session's, added up over the sessions", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 6), modelRequest(SECOND, 2, 6)]);

	const { time } = record.totals.getOf("AP");

	assert.equal(time.workingMs, 8 * MINUTE);
});

test("the working time is cut to the period", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 6)]);

	const { time } = record.totals.getOf("AP", minute(4));

	assert.equal(time.workingMs, 2 * MINUTE);
});

test("the waiting is the rest of the time inside all the claims", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	finishWork(record, {
		item,
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const { time } = record.totals.getOf("AP");

	assert.equal(time.waitingMs, 6 * MINUTE);
});

test("the waiting is cut to the period", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	finishWork(record, {
		item,
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const { time } = record.totals.getOf("AP", minute(4));

	assert.equal(time.waitingMs, 4 * MINUTE);
});

test("the unassigned working time is the working time outside any claim", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	claimWork(record, {
		item,
		from: 5,
		to: 10,
		reports: [modelRequest(FIRST, 1, 4), modelRequest(FIRST, 6, 8)],
	});

	const { time } = record.totals.getOf("AP");

	assert.deepEqual(
		[time.workingMs, time.unassignedWorkingMs],
		[5 * MINUTE, 3 * MINUTE],
	);
});

test("the defect working time is the working time inside the claims on defects", () => {
	const record = recordWithSessions();
	const task = create(record, "task");
	const defect = create(record, "defect");
	finishWork(record, {
		item: task,
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});
	claimWork(record, {
		item: defect,
		from: 10,
		to: 20,
		reports: [modelRequest(FIRST, 12, 15)],
	});

	const { time } = record.totals.getOf("AP");

	assert.deepEqual(
		[time.workingMs, time.defectWorkingMs],
		[7 * MINUTE, 3 * MINUTE],
	);
});

test("the defect working time is cut to the period", () => {
	const record = recordWithSessions();
	const defect = create(record, "defect");
	claimWork(record, {
		item: defect,
		from: 0,
		to: 20,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const { time } = record.totals.getOf("AP", minute(5));

	assert.equal(time.defectWorkingMs, 1 * MINUTE);
});

test("the items done are the work items marked done in the period", () => {
	const record = recordWithSessions();
	finishWork(record, { item: create(record, "task"), from: 0, to: 3 });
	finishWork(record, { item: create(record, "task"), from: 4, to: 8 });
	create(record, "task");

	const everything = record.totals.getOf("AP").itemsDone;
	const sinceMinute5 = record.totals.getOf("AP", minute(5)).itemsDone;

	assert.deepEqual([everything, sinceMinute5], [2, 1]);
});

test("the defects found are the defects filed in the period, done or not", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	const early = create(record, "defect");
	record.atMinute(6);
	create(record, "defect");
	create(record, "task");
	finishWork(record, { item: early, from: 7, to: 8, cause });

	const everything = record.totals.getOf("AP").defectsFound;
	const sinceMinute5 = record.totals.getOf("AP", minute(5)).defectsFound;

	assert.deepEqual([everything, sinceMinute5], [2, 1]);
});

test("the defects worked on are those with working time inside a claim in the period", () => {
	const record = recordWithSessions();
	const worked = create(record, "defect");
	const onlyClaimed = create(record, "defect");
	create(record, "defect");
	claimWork(record, {
		item: worked,
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 4)],
	});
	claimWork(record, { item: onlyClaimed, from: 10, to: 20 });

	const everything = record.totals.getOf("AP").defectsWorkedOn;
	const sinceMinute5 = record.totals.getOf("AP", minute(5)).defectsWorkedOn;

	assert.deepEqual([everything, sinceMinute5], [1, 0]);
});

// Session 1 works on a defect from minute 0 to 10, with one request of its
// own, and then moves to a task. The defect is archived at minute 20.
function recordWithArchivedDefect(): Setup & { readonly defect: string } {
	const record = recordWithSessions();
	const defect = create(record, "defect");
	const task = create(record, "task");
	claimWork(record, {
		item: defect,
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});
	claimWork(record, { item: task, from: 10, to: 20 });
	record.archive.archiveWorkItem(defect, api);
	return { ...record, defect };
}

test("an archived defect is not among the defects found", () => {
	const record = recordWithArchivedDefect();

	assert.equal(record.totals.getOf("AP").defectsFound, 0);
});

test("a defect filed and archived inside a period of days is not among its defects found, and is again when it is brought back", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	const defect = create(record, "defect");
	record.atMinute(6);
	record.archive.archiveWorkItem(defect, api);
	const found = () => record.totals.getOfLastDays("AP", 1).defectsFound;
	assert.equal(found(), 0);

	record.atMinute(7);
	record.archive.restoreWorkItem(defect, api);

	assert.equal(found(), 1);
});

test("what was spent on an archived defect stays in the defects worked on and the defect working time", () => {
	const record = recordWithArchivedDefect();

	const { defectsWorkedOn, time } = record.totals.getOf("AP");

	assert.deepEqual([defectsWorkedOn, time.defectWorkingMs], [1, 4 * MINUTE]);
});

test("what was spent on an archived work item stays in the usage and the working time, and is not unassigned", () => {
	const record = recordWithArchivedDefect();

	const { usage, unassigned, time } = record.totals.getOf("AP");

	assert.deepEqual(
		usage.map((total) => total.requests),
		[1],
	);
	assert.deepEqual(unassigned, []);
	assert.deepEqual([time.workingMs, time.unassignedWorkingMs], [4 * MINUTE, 0]);
});

test("a session's own usage keeps what it spent on an archived work item", () => {
	const record = recordWithArchivedDefect();

	const usage = record.runs.getOf("AP", 1).flatMap((run) => run.usage);

	assert.deepEqual(
		usage.map((entry) => entry.item),
		[record.defect],
	);
});

test("the overhead adds up the calls of every session recorded in the period", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 10, 30));
	record.atMinute(6);
	record.toolCalls.measure(call(2, 20, 60));

	const everything = record.totals.getOf("AP").overhead;
	const sinceMinute5 = record.totals.getOf("AP", minute(5)).overhead;

	assert.deepEqual(
		[everything, sinceMinute5],
		[
			{ calls: 2, inputBytes: 30, resultBytes: 90, estimatedTokens: 30 },
			{ calls: 1, inputBytes: 20, resultBytes: 60, estimatedTokens: 20 },
		],
	);
});

test("the overhead's share is over the tokens of the period's usage", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 1, 2), modelRequest(SECOND, 6, 8)]);
	record.toolCalls.measure(call(1, 10, 30));

	const { overhead } = record.totals.getOf("AP", minute(5));

	assert.equal(overhead.estimatedShare, 0.1);
});

test("a work item that is not done is in no row", () => {
	const record = recordWithSessions();
	claimWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	assert.deepEqual(rowsIn(record), []);
});

test("a row holds the whole cost and time of the work item it covers", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 1,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const { rows } = record.totals.getOf("AP");

	assert.deepEqual(rows, [
		{
			kind: "task",
			model: SONNET,
			effort: "medium",
			itemsDone: 1,
			mixedItems: 0,
			inputTokens: 10,
			outputTokens: 20,
			cacheReadTokens: 30,
			cacheCreationTokens: 40,
			costUsd: 0.25,
			workingMs: 4 * MINUTE,
			waitingMs: 5 * MINUTE,
			elapsedMs: 10 * MINUTE,
			defectsCaused: 0,
		},
	]);
});

test("work items of one kind, model and effort share a row that adds them up", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});
	finishWork(record, {
		item: create(record, "task"),
		from: 10,
		to: 20,
		reports: [modelRequest(FIRST, 12, 15)],
	});

	const [row, ...others] = record.totals.getOf("AP").rows;

	assert.deepEqual(
		[others.length, row?.itemsDone, row?.inputTokens, row?.workingMs],
		[0, 2, 20, 7 * MINUTE],
	);
});

test("a work item done before the period is in no row of it", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 3,
		reports: [modelRequest(FIRST, 1, 2)],
	});
	record.atMinute(10);

	assert.deepEqual(rowsIn(record, minute(5)), []);
});

test("a work item done in the period brings what was spent on it before the period", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 20,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const [row] = record.totals.getOf("AP", minute(10)).rows;

	assert.deepEqual(
		[row?.inputTokens, row?.workingMs, row?.elapsedMs],
		[10, 4 * MINUTE, 20 * MINUTE],
	);
});

test("a work item is in the row of the model that spent the most tokens on it, and counts as mixed", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 1, 2),
			modelRequest(FIRST, 3, 4, { model: OPUS, effort: "high" }),
			modelRequest(FIRST, 5, 6, { model: OPUS, effort: "high" }),
		],
	});

	const [row, ...others] = record.totals.getOf("AP").rows;

	assert.deepEqual(
		[others.length, row?.model, row?.effort, row?.mixedItems, row?.inputTokens],
		[0, OPUS, "high", 1, 30],
	);
});

test("the model is chosen by its tokens at all its efforts together", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 1, 2, { effort: "low" }),
			modelRequest(FIRST, 3, 4, { effort: "high" }),
			modelRequest(FIRST, 5, 6, {
				model: OPUS,
				effort: "high",
				inputTokens: 60,
			}),
		],
	});

	assert.deepEqual(rowsIn(record), [["task", SONNET, "low", 1]]);
});

test("the effort is the one the chosen model spent the most tokens at", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 1, 2, { effort: "low" }),
			modelRequest(FIRST, 3, 4, { effort: "high" }),
			modelRequest(FIRST, 5, 6, { effort: "high" }),
		],
	});

	assert.deepEqual(rowsIn(record), [["task", SONNET, "high", 1]]);
});

test("several efforts of one model do not make a work item mixed", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 1, 2, { effort: "low" }),
			modelRequest(FIRST, 3, 4, { effort: "high" }),
		],
	});

	const [row] = record.totals.getOf("AP").rows;

	assert.equal(row?.mixedItems, 0);
});

test("on a tie the model whose first request on the work item was made earlier is chosen", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 5, 6),
			modelRequest(FIRST, 1, 2, { model: OPUS, effort: "high" }),
		],
	});

	assert.deepEqual(rowsIn(record), [["task", OPUS, "high", 1]]);
});

test("a sub-agent's usage does not choose the row, and its tokens are in the row", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 1, 2),
			modelRequest(FIRST, 3, 4, { ...EXPLORE, model: HAIKU }),
			modelRequest(FIRST, 5, 6, { ...EXPLORE, model: HAIKU }),
		],
	});

	const [row, ...others] = record.totals.getOf("AP").rows;

	assert.deepEqual(
		[others.length, row?.model, row?.mixedItems, row?.inputTokens],
		[0, SONNET, 0, 30],
	);
});

test("a work item with no usage of a main run is in a row with no model", () => {
	const record = recordWithSessions();
	finishWork(record, { item: create(record, "task"), from: 0, to: 10 });

	const [row] = record.totals.getOf("AP").rows;

	assert.deepEqual(
		[row?.kind, row !== undefined && "model" in row, row?.itemsDone],
		["task", false, 1],
	);
});

test("a row counts the defects its work items caused, filed at any time and done or not", () => {
	const record = recordWithSessions();
	const task = create(record, "task");
	finishWork(record, { item: task, from: 0, to: 2 });
	const fixed = create(record, "defect");
	finishWork(record, { item: fixed, from: 3, to: 4, cause: task });

	const sinceMinute1 = record.totals.getOf("AP", minute(1)).rows;

	assert.deepEqual(
		sinceMinute1.map((row) => [row.kind, row.defectsCaused]),
		[
			["defect", 0],
			["task", 1],
		],
	);
});

test("a defect whose cause is unknown counts against no row", () => {
	const record = recordWithSessions();
	finishWork(record, { item: create(record, "task"), from: 0, to: 2 });
	finishWork(record, {
		item: create(record, "defect"),
		from: 3,
		to: 4,
		cause: "unknown",
	});

	const { rows } = record.totals.getOf("AP");

	assert.deepEqual(
		rows.map((row) => row.defectsCaused),
		[0, 0],
	);
});

test("the rows are ordered by kind, as feature, defect, task", () => {
	const record = recordWithSessions();
	const task = create(record, "task");
	const defect = create(record, "defect");
	const feature = create(record, "feature");
	finishWork(record, { item: task, from: 0, to: 1 });
	finishWork(record, { item: defect, from: 2, to: 3, cause: "unknown" });
	finishWork(record, { item: feature, from: 4, to: 5 });

	const { rows } = record.totals.getOf("AP");

	assert.deepEqual(
		rows.map((row) => row.kind),
		["feature", "defect", "task"],
	);
});

test("the rows of one kind are ordered as their first work item was created", () => {
	const record = recordWithSessions();
	const first = create(record, "task");
	const second = create(record, "task");
	finishWork(record, {
		item: second,
		from: 0,
		to: 5,
		reports: [modelRequest(FIRST, 1, 2)],
	});
	finishWork(record, {
		item: first,
		from: 5,
		to: 10,
		reports: [modelRequest(FIRST, 6, 7, { model: OPUS, effort: "high" })],
	});

	assert.deepEqual(rowsIn(record), [
		["task", OPUS, "high", 1],
		["task", SONNET, "medium", 1],
	]);
});

test("a work item whose model reported no effort is in a row with no effort", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 1, 2, { effort: undefined })],
	});

	const [row] = record.totals.getOf("AP").rows;

	assert.deepEqual(
		[row?.model, row !== undefined && "effort" in row],
		[SONNET, false],
	);
});

test("a claim that ended before the period adds no waiting to it", () => {
	const record = recordWithSessions();
	finishWork(record, { item: create(record, "task"), from: 0, to: 4 });
	record.atMinute(10);

	const { time } = record.totals.getOf("AP", minute(5));

	assert.equal(time.waitingMs, 0);
});

// The project AP and its session 1, on a clock that moves on a second each
// time it is read.
function recordOnMovingClock(): PortalRecord {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => {
			now = now.add({ seconds: 1 });
			return now;
		},
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return record;
}

test("the totals of the last days start that many times 24 hours before their end", () => {
	const record = recordOnMovingClock();

	const { from, to } = record.totals.getOfLastDays("AP", 7);

	assert.equal(textOf(from), textOf(to.subtract({ hours: 7 * 24 })));
});

test("a claim still held is counted up to the end of the totals", () => {
	const record = recordOnMovingClock();
	const item = record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	record.claims.begin({ item, session: 1 });
	const [claim] = record.claims.getHeld("AP");

	const { to, time } = record.totals.getOfLastDays("AP", 7);

	assert.equal(time.waitingMs, claim?.beganAt.until(to).total("milliseconds"));
});

test("a claim still held is cut to the period, and waits up to now", () => {
	const record = recordWithSessions();
	claimWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 6)],
	});

	const { time } = record.totals.getOf("AP", minute(4));

	assert.equal(time.waitingMs, 4 * MINUTE);
});

// Session 1 claims a task at noon and shows its last sign of life at minute
// 10. At minute 50 it has been silent too long, so its claim ended at 10.
function recordWithLapsedClaim(): Setup {
	const record = recordWithSessions();
	claimWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [modelRequest(FIRST, 2, 4)],
	});
	record.atMinute(50);
	return record;
}

test("a claim that lapsed is cut to the period, up to the last sign of life", () => {
	const record = recordWithLapsedClaim();

	const { time } = record.totals.getOf("AP", minute(5));

	assert.equal(time.waitingMs, 5 * MINUTE);
});

test("a claim that lapsed before the period adds nothing to it", () => {
	const record = recordWithLapsedClaim();

	const { time } = record.totals.getOf("AP", minute(20));

	assert.deepEqual([time.workingMs, time.waitingMs], [0, 0]);
});

test("a tool run under way at the start of the period counts from the start", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([
		{
			kind: "tool-run",
			claudeCodeSessionId: FIRST,
			madeAt: minute(6),
			tool: "Bash",
			durationMs: 4 * MINUTE,
			inputBytes: 10,
			resultBytes: 10,
		},
	]);

	const { time } = record.totals.getOf("AP", minute(4));

	assert.equal(time.workingMs, 2 * MINUTE);
});

test("the unassigned working time is cut to the period", () => {
	const record = recordWithSessions();
	claimWork(record, {
		item: create(record, "task"),
		from: 5,
		to: 10,
		reports: [modelRequest(FIRST, 1, 4), modelRequest(FIRST, 6, 8)],
	});

	const { time } = record.totals.getOf("AP", minute(2));

	assert.equal(time.unassignedWorkingMs, 2 * MINUTE);
});

test("on a tie the effort whose first request on the work item was made earlier is chosen", () => {
	const record = recordWithSessions();
	finishWork(record, {
		item: create(record, "task"),
		from: 0,
		to: 10,
		reports: [
			modelRequest(FIRST, 5, 6, { effort: "low" }),
			modelRequest(FIRST, 1, 2, { effort: "high" }),
		],
	});

	assert.deepEqual(rowsIn(record), [["task", SONNET, "high", 1]]);
});

test("what happened at the very start of the period is in it", () => {
	const record = recordWithSessions();
	const task = create(record, "task");
	claimWork(record, { item: task, from: 0, to: 5 });
	record.claims.finish({ item: task, session: 1 });
	const defect = create(record, "defect");
	record.claims.begin({ item: defect, session: 2 });
	record.toolCalls.measure(call(2, 10, 30));
	record.atMinute(10);

	const totals = record.totals.getOf("AP", minute(5));

	assert.deepEqual(
		[
			totals.itemsDone,
			totals.defectsFound,
			totals.overhead.calls,
			totals.time.waitingMs,
		],
		[1, 1, 1, 5 * MINUTE],
	);
});

test("a sub-agent's usage is in the usage and the unassigned usage", () => {
	const record = recordWithSessions();
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 4, EXPLORE)]);

	const { usage, unassigned } = record.totals.getOf("AP");

	assert.deepEqual(
		[usage, unassigned].map((totals) => totals.map((total) => total.requests)),
		[[1], [1]],
	);
});

test("a defect filed before the period and worked on in it counts as worked on", () => {
	const record = recordWithSessions();
	claimWork(record, {
		item: create(record, "defect"),
		from: 0,
		to: 20,
		reports: [modelRequest(FIRST, 8, 10)],
	});

	const { defectsWorkedOn } = record.totals.getOf("AP", minute(5));

	assert.equal(defectsWorkedOn, 1);
});
