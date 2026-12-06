import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { DefectRow } from "../../src/record/defect-rows.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { ProjectTotals } from "../../src/record/totals.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const DEVELOPER = { subAgentId: "developer-1", subAgentType: "developer" };

const SONNET = "claude-sonnet-5-5";
const OPUS = "claude-opus-5-5";

const MINUTE = 60_000;

const CAUSE_KEYS = [
	"cause",
	"causeTitle",
	"causeModel",
	"causeEffort",
	"causeMixed",
];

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

// A new work item, created at the minute the clock stands at.
function create(record: Setup, kind: WorkItemKind, project = "AP"): string {
	return record.workItems.create(
		{ project, kind, title: `A ${kind}`, description: "" },
		api,
	);
}

// A new defect, created so many minutes after noon.
function fileDefectAt(record: Setup, minutes: number): string {
	record.atMinute(minutes);
	return create(record, "defect");
}

// A model request of session 1, of 100 tokens on Sonnet at medium effort,
// under way from one minute after noon to another.
function modelRequest(
	from: number,
	to: number,
	more: Partial<ModelRequest> = {},
): ModelRequest {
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

type Work = {
	readonly item: string;
	readonly from: number;
	readonly to: number;
	readonly reports?: readonly Report[];
	// For a defect: the work item that caused it, or the word "unknown".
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

// A task that session 1 worked on from minute 0 and marked done at minute 4,
// with the reports given, and a defect that it caused: filed at minute 6,
// claimed at minute 7 and marked done at minute 9.
function recordWithCausedDefect(taskReports: readonly Report[]): Setup & {
	readonly task: string;
	readonly defect: string;
} {
	const record = recordWithSessions();
	const task = create(record, "task");
	finishWork(record, { item: task, from: 0, to: 4, reports: taskReports });
	const defect = fileDefectAt(record, 6);
	finishWork(record, { item: defect, from: 7, to: 9, cause: task });
	return { ...record, task, defect };
}

function totalsOf(
	record: Setup,
	from?: Temporal.Instant,
	project = "AP",
): ProjectTotals {
	return record.totals.getOf(project, from);
}

function defectsIn(
	record: Setup,
	from?: Temporal.Instant,
): readonly DefectRow[] {
	return totalsOf(record, from).defects;
}

function idsIn(record: Setup, from?: Temporal.Instant): string[] {
	return defectsIn(record, from).map((row) => row.id);
}

// The keys of a cause that the row has.
function causeKeysOf(row: DefectRow | undefined): string[] {
	return CAUSE_KEYS.filter((key) => row !== undefined && key in row);
}

test("a project with no defect has no row", () => {
	const record = recordWithSessions();
	create(record, "task");
	create(record, "feature");

	assert.deepEqual(defectsIn(record), []);
});

test("an open defect's row has what it is, when it was found and its time, and nothing of a cause", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 5);
	record.atMinute(9);

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => ({ ...row, foundAt: row.foundAt.toString() })),
		[
			{
				id: defect,
				title: "A defect",
				status: "open",
				foundAt: "2026-12-04T12:05:00Z",
				time: { workingMs: 0, waitingMs: 0 },
			},
		],
	);
});

test("a started defect's row has its status and its time so far", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 1);
	claimWork(record, {
		item: defect,
		from: 2,
		to: 6,
		reports: [modelRequest(3, 4)],
	});

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.status, row.time]),
		[["started", { workingMs: MINUTE, waitingMs: 3 * MINUTE }]],
	);
});

test("a defect done with a cause names the cause, with its title, model and effort", () => {
	const record = recordWithCausedDefect([modelRequest(1, 3)]);

	const [row] = defectsIn(record);

	assert.deepEqual(
		[
			row?.status,
			row?.cause,
			row?.causeTitle,
			row?.causeModel,
			row?.causeEffort,
			row !== undefined && "causeMixed" in row,
		],
		["done", record.task, "A task", SONNET, "medium", false],
	);
});

test("a done defect's time has how long it lived and how long it was from found to done", () => {
	const record = recordWithCausedDefect([]);

	const [row] = defectsIn(record);

	assert.deepEqual(
		[row?.time.livedMs, row?.time.elapsedMs],
		[2 * MINUTE, 3 * MINUTE],
	);
});

test("a defect done with the cause unknown has nothing of a cause", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 1);
	finishWork(record, { item: defect, from: 2, to: 4, cause: "unknown" });

	const [row] = defectsIn(record);

	assert.deepEqual([row?.status, causeKeysOf(row)], ["done", []]);
});

test("a cause that only a sub-agent worked on is named with no model", () => {
	const record = recordWithCausedDefect([modelRequest(1, 3, DEVELOPER)]);

	const [row] = defectsIn(record);

	assert.deepEqual(causeKeysOf(row), ["cause", "causeTitle"]);
});

test("a cause that main runs of two models worked on is mixed, under the model that spent more tokens", () => {
	const record = recordWithCausedDefect([
		modelRequest(1, 2),
		modelRequest(2, 3, { model: OPUS, inputTokens: 500 }),
	]);

	const [row] = defectsIn(record);

	assert.deepEqual([row?.causeModel, row?.causeMixed], [OPUS, true]);
});

test("a sub-agent's usage on the cause does not make it mixed", () => {
	const record = recordWithCausedDefect([
		modelRequest(1, 2),
		modelRequest(2, 3, { ...DEVELOPER, model: OPUS, inputTokens: 500 }),
	]);

	const [row] = defectsIn(record);

	assert.deepEqual(
		[row?.causeModel, row !== undefined && "causeMixed" in row],
		[SONNET, false],
	);
});

test("a row has the title its defect and its cause have now", () => {
	const record = recordWithCausedDefect([]);
	record.workItems.edit(
		{ item: record.defect, title: "A renamed defect" },
		api,
	);
	record.workItems.edit({ item: record.task, title: "A renamed task" }, api);

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.title, row.causeTitle]),
		[["A renamed defect", "A renamed task"]],
	);
});

test("a task changed into a defect has a row, found when it was created", () => {
	const record = recordWithSessions();
	record.atMinute(3);
	const task = create(record, "task");
	record.atMinute(8);
	record.workItems.edit({ item: task, kind: "defect" }, api);

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.id, row.foundAt.toString()]),
		[[task, "2026-12-04T12:03:00Z"]],
	);
});

test("a defect changed into a task has no row", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 3);
	record.workItems.edit({ item: defect, kind: "task" }, api);

	assert.deepEqual(defectsIn(record), []);
});

test("a defect created before the period has no row, though it was fixed in it", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 2);
	finishWork(record, { item: defect, from: 11, to: 12, cause: "unknown" });

	assert.deepEqual(idsIn(record, minute(10)), []);
});

test("a defect created at the very start of the period has a row", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 10);

	assert.deepEqual(idsIn(record, minute(10)), [defect]);
});

test("a defect found in the period keeps its cause, the cause's title and model and how long it lived, from before the period", () => {
	const record = recordWithCausedDefect([modelRequest(1, 3)]);

	const [row] = defectsIn(record, minute(5));

	assert.deepEqual(
		[row?.id, row?.cause, row?.causeTitle, row?.causeModel, row?.time.livedMs],
		[record.defect, record.task, "A task", SONNET, 2 * MINUTE],
	);
});

test("the rows are in the order the defects were created, and two created at one moment in the order of the log", () => {
	const record = recordWithSessions();
	const first = fileDefectAt(record, 1);
	const second = create(record, "defect");
	const third = fileDefectAt(record, 2);
	finishWork(record, { item: third, from: 3, to: 4, cause: "unknown" });

	assert.deepEqual(idsIn(record), [first, second, third]);
});

test("there are as many rows as defects found, of everything and of a period", () => {
	const record = recordWithSessions();
	fileDefectAt(record, 1);
	fileDefectAt(record, 11);
	create(record, "task");

	const everything = totalsOf(record);
	const period = totalsOf(record, minute(10));

	assert.deepEqual(
		[
			[everything.defects.length, everything.defectsFound],
			[period.defects.length, period.defectsFound],
		],
		[
			[2, 2],
			[1, 1],
		],
	);
});

test("another project's defect is in no row of this one", () => {
	const record = recordWithSessions();
	record.projects.create({ key: "XX", name: "Another project" }, api);
	const other = create(record, "defect", "XX");

	assert.deepEqual(
		[
			idsIn(record),
			totalsOf(record, undefined, "XX").defects.map((row) => row.id),
		],
		[[], [other]],
	);
});

test("an archived defect has no row", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 1);
	record.archive.archiveWorkItem(defect, api);

	assert.deepEqual(defectsIn(record), []);
});

test("a defect brought back from the archive has its row again", () => {
	const record = recordWithSessions();
	const defect = fileDefectAt(record, 1);
	record.archive.archiveWorkItem(defect, api);
	record.archive.restoreWorkItem(defect, api);

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.id, row.status]),
		[[defect, "open"]],
	);
});

test("a defect whose cause is archived still names it, with its title and model", () => {
	const record = recordWithSessions();
	const task = create(record, "task");
	claimWork(record, {
		item: task,
		from: 0,
		to: 3,
		reports: [modelRequest(1, 2)],
	});
	const defect = fileDefectAt(record, 4);
	finishWork(record, { item: defect, from: 5, to: 6, cause: task });
	record.archive.archiveWorkItem(task, api);

	const rows = defectsIn(record);

	assert.deepEqual(
		rows.map((row) => [row.cause, row.causeTitle, row.causeModel]),
		[[task, "A task", SONNET]],
	);
});
