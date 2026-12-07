import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import type { EventLog } from "../../src/record/event-log.ts";
import type { Report } from "../../src/record/reports.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };
const SONNET = "claude-sonnet-5-5";
const MINUTE = 60_000;

type Setup = PortalRecord & {
	readonly log: EventLog;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

type ModelRequest = Extract<Report, { kind: "model-request" }>;

// The projects AP and XY, with the sessions 1 and 2 of AP, opened by the
// Claude Code sessions FIRST and SECOND, and the session 1 of XY. The clock
// stands at noon until it is moved, so every event is of one moment.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const claudeCodeSessionId of [FIRST, SECOND]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function create(
	record: PortalRecord,
	kind: WorkItemKind,
	{ project = "AP", title = `A ${kind}` } = {},
): string {
	return record.workItems.create(
		{ project, kind, title, description: "" },
		api,
	);
}

// Creates a task, and has the session claim and finish it.
function finishTask(
	record: PortalRecord,
	{ project = "AP", session = 1, title = "A task" } = {},
): string {
	const item = create(record, "task", { project, title });
	record.claims.begin({ item, session });
	record.claims.finish({ item, session });
	return item;
}

// Creates a defect, and has the session claim and finish it with the cause.
function finishDefect(
	record: PortalRecord,
	cause: string,
	{ session = 1, title = "A defect" } = {},
): string {
	const item = create(record, "defect", { title });
	record.claims.begin({ item, session });
	record.claims.finish({ item, session, cause });
	return item;
}

// The session claims a new task, and so lets go of what it held.
function letGo(record: PortalRecord, session: number): void {
	record.claims.begin({ item: create(record, "task"), session });
}

function startRetrospective(record: PortalRecord, session = 1): string {
	return record.retrospectives.start({ project: "AP", session }).retrospective
		.item;
}

// Starts a retrospective for the session and finishes its work item.
function closeRetrospective(record: PortalRecord, session = 1): string {
	const item = startRetrospective(record, session);
	record.claims.finish({ item, session });
	return item;
}

// A model request of 100 tokens on Sonnet, costing $0.25, under way from one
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
		madeAt: noon.add({ minutes: to }),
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

function fault(record: PortalRecord, item: string): number {
	return record.findings.record(
		{ item, foundBy: "reviewer", text: "A fault.", countsAgainst: "main" },
		api,
	).number;
}

function itemsOf(record: PortalRecord, project = "AP") {
	return record.workSinceLast.getOf(project).workItems.map(({ item }) => item);
}

function defectsOf(record: PortalRecord) {
	return record.workSinceLast.getOf("AP").defects.map(({ item }) => item);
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

test("with no retrospective, the period starts when the project began, and has no number", () => {
	const record = recordWithSessions();
	const cause = finishTask(record, { title: "The cause" });
	const defect = finishDefect(record, cause, { title: "It breaks" });

	assert.deepEqual(record.workSinceLast.getOf("AP"), {
		defects: [
			{ item: defect, title: "It breaks", cause, causeTitle: "The cause" },
		],
		workItems: [
			{
				item: cause,
				title: "The cause",
				kind: "task",
				faultsCaught: 0,
				findingsRejected: 0,
			},
			{
				item: defect,
				title: "It breaks",
				kind: "defect",
				faultsCaught: 0,
				findingsRejected: 0,
			},
		],
	});
});

test("an empty project has two empty lists", () => {
	const record = recordWithSessions();

	assert.deepEqual(record.workSinceLast.getOf("AP"), {
		defects: [],
		workItems: [],
	});
});

test("with one closed, the period starts at its start, and names it", () => {
	const record = recordWithSessions();
	finishTask(record);
	closeRetrospective(record);
	const after = finishTask(record);

	const since = record.workSinceLast.getOf("AP");

	assert.equal(since.retrospective, 1);
	assert.deepEqual(itemsOf(record), [after]);
});

test("with one under way and none before, the period starts when the project began", () => {
	const record = recordWithSessions();
	const before = finishTask(record, { session: 2 });
	startRetrospective(record);
	const during = finishTask(record, { session: 2 });

	const since = record.workSinceLast.getOf("AP");

	assert.equal(since.retrospective, undefined);
	assert.deepEqual(itemsOf(record), [before, during]);
});

test("with one under way and one before it, the period starts at the one before", () => {
	const record = recordWithSessions();
	finishTask(record, { session: 2 });
	closeRetrospective(record);
	const between = finishTask(record, { session: 2 });
	startRetrospective(record);
	const during = finishTask(record, { session: 2 });

	const since = record.workSinceLast.getOf("AP");

	assert.equal(since.retrospective, 1);
	assert.deepEqual(itemsOf(record), [between, during]);
});

test("the newest archived is not under way, and the period starts at it", () => {
	const record = recordWithSessions();
	finishTask(record, { session: 2 });
	const item = startRetrospective(record);
	const during = finishTask(record, { session: 2 });
	letGo(record, 1);
	record.archive.archiveWorkItem(item, api);

	const since = record.workSinceLast.getOf("AP");

	assert.equal(since.retrospective, 1);
	assert.deepEqual(itemsOf(record), [during]);
});

test("the newest brought back is under way again, and the period starts before it", () => {
	const record = recordWithSessions();
	const before = finishTask(record, { session: 2 });
	const item = startRetrospective(record);
	letGo(record, 1);
	record.archive.archiveWorkItem(item, api);
	record.archive.restoreWorkItem(item, api);
	const during = finishTask(record, { session: 2 });

	const since = record.workSinceLast.getOf("AP");

	assert.equal(since.retrospective, undefined);
	assert.deepEqual(itemsOf(record), [before, during]);
});

test("at one moment, only the log's order places a work item before or after the start", () => {
	const record = recordWithSessions();
	finishTask(record);
	closeRetrospective(record);
	const after = finishTask(record);

	assert.deepEqual(itemsOf(record), [after]);
});

test("a retrospective's own work item is in neither list, an older one finished while a newer one is under way", () => {
	const record = recordWithSessions();
	const cause = finishTask(record, { session: 2 });
	const older = startRetrospective(record);
	const after = finishTask(record, { session: 2 });
	letGo(record, 1);
	record.archive.archiveWorkItem(older, api);
	startRetrospective(record, 2);
	record.archive.restoreWorkItem(older, api);
	record.workItems.edit({ item: older, kind: "defect" }, api);
	record.claims.begin({ item: older, session: 1 });
	record.claims.finish({ item: older, session: 1, cause });

	assert.equal(record.workSinceLast.getOf("AP").retrospective, 1);
	assert.deepEqual(itemsOf(record), [after]);
	assert.deepEqual(defectsOf(record), []);
});

test("a defect caused by a retrospective's work item stays in the list", () => {
	const record = recordWithSessions();
	const retrospective = closeRetrospective(record);
	closeRetrospective(record);
	const defect = finishDefect(record, retrospective);

	const { defects } = record.workSinceLast.getOf("AP");

	assert.deepEqual(defects, [
		{
			item: defect,
			title: "A defect",
			cause: retrospective,
			causeTitle: "Retrospective 1",
		},
	]);
});

test("a defect finished with its cause unknown is among the work items, not the defects", () => {
	const record = recordWithSessions();
	const defect = finishDefect(record, "unknown");

	assert.deepEqual(itemsOf(record), [defect]);
	assert.deepEqual(defectsOf(record), []);
});

test("a defect edited to a task after its finish keeps its cause in the defects, and reads as a task", () => {
	const record = recordWithSessions();
	const cause = finishTask(record);
	const defect = finishDefect(record, cause);
	record.workItems.edit({ item: defect, kind: "task" }, api);

	const since = record.workSinceLast.getOf("AP");

	assert.deepEqual(
		since.defects.map(({ item, cause }) => [item, cause]),
		[[defect, cause]],
	);
	assert.equal(
		since.workItems.find(({ item }) => item === defect)?.kind,
		"task",
	);
});

test("titles are the titles now, the cause's as well", () => {
	const record = recordWithSessions();
	const cause = finishTask(record, { title: "Old cause" });
	const defect = finishDefect(record, cause, { title: "Old defect" });
	record.workItems.edit({ item: cause, title: "New cause" }, api);
	record.workItems.edit({ item: defect, title: "New defect" }, api);

	const since = record.workSinceLast.getOf("AP");

	assert.deepEqual(since.defects, [
		{ item: defect, title: "New defect", cause, causeTitle: "New cause" },
	]);
	assert.deepEqual(
		since.workItems.map(({ title }) => title),
		["New cause", "New defect"],
	);
});

test("work items and a defect marked done by a handoff are in", () => {
	const record = recordWithSessions();
	const cause = finishTask(record);
	const task = create(record, "task");
	const defect = create(record, "defect");
	record.claims.begin({ item: task, session: 2 });
	record.claims.begin({ item: defect, session: 2 });
	record.handoffs.record({
		project: "AP",
		session: 2,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item: task }, { item: defect, cause }],
		itemsLeft: [],
	});

	assert.deepEqual(itemsOf(record), [cause, task, defect]);
	assert.deepEqual(defectsOf(record), [defect]);
});

test("each list is in the order of its events, not of the work items' numbers", () => {
	const record = recordWithSessions();
	const cause = finishTask(record);
	const first = create(record, "defect");
	const second = create(record, "defect");
	record.claims.begin({ item: second, session: 1 });
	record.claims.finish({ item: second, session: 1, cause });
	record.claims.begin({ item: first, session: 2 });
	record.claims.finish({ item: first, session: 2, cause });

	assert.deepEqual(itemsOf(record), [cause, second, first]);
	assert.deepEqual(defectsOf(record), [second, first]);
});

test("a work item claimed and not finished is not in", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	record.claims.begin({ item, session: 1 });

	assert.deepEqual(itemsOf(record), []);
});

test("the money is all spent on the work item, a sub-agent's run added", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	record.atMinute(1);
	record.claims.begin({ item, session: 1 });
	record.atMinute(10);
	record.reports.take([
		modelRequest(FIRST, 2, 4),
		modelRequest(FIRST, 5, 6, EXPLORE),
	]);
	record.claims.finish({ item, session: 1 });

	const [entry] = record.workSinceLast.getOf("AP").workItems;

	assert.equal(entry?.costUsd, 0.5);
});

test("the working time is the Project page's for the work item", () => {
	const record = recordWithSessions();
	const item = create(record, "task");
	record.atMinute(1);
	record.claims.begin({ item, session: 1 });
	record.atMinute(10);
	record.reports.take([modelRequest(FIRST, 2, 4), modelRequest(FIRST, 6, 9)]);
	record.claims.finish({ item, session: 1 });

	const [entry] = record.workSinceLast.getOf("AP").workItems;

	assert.ok((entry?.workingMs ?? 0) > 0);
	assert.equal(entry?.workingMs, record.times.getOfWorkItem(item).workingMs);
});

test("with no run on the work item, money and working time are absent", () => {
	const record = recordWithSessions();
	finishTask(record);

	const [entry] = record.workSinceLast.getOf("AP").workItems;

	assert.ok(entry !== undefined);
	assert.equal("costUsd" in entry, false);
	assert.equal("workingMs" in entry, false);
});

test("faults and rejected are counted, a withdrawn and a for-later finding in neither", () => {
	const record = recordWithSessions();
	const later = create(record, "task");
	const item = create(record, "task");
	record.claims.begin({ item, session: 1 });
	fault(record, item);
	fault(record, item);
	const rejected = fault(record, item);
	record.findings.reject({ item, number: rejected }, api);
	const withdrawn = fault(record, item);
	record.findings.withdraw({ item, number: withdrawn }, api);
	record.findings.record(
		{ item, foundBy: "reviewer", text: "Later.", forLater: later },
		api,
	);
	record.claims.finish({ item, session: 1 });

	const [entry] = record.workSinceLast.getOf("AP").workItems;

	assert.equal(entry?.faultsCaught, 2);
	assert.equal(entry?.findingsRejected, 1);
});

test("another project's work is not in, and it has its own", () => {
	const record = recordWithSessions();
	const ours = finishTask(record);
	const theirs = finishTask(record, { project: "XY", session: 1 });

	assert.deepEqual(itemsOf(record), [ours]);
	assert.deepEqual(itemsOf(record, "XY"), [theirs]);
});

test("an unknown project is refused, and nothing is added", () => {
	const record = recordWithSessions();
	const before = record.log.getEvents("AP").length;

	assert.throws(() => record.workSinceLast.getOf("ZZ"), UnknownProjectError);
	assert.equal(record.log.getEvents("AP").length, before);
});

// The reads of one answer, with one more task finished after a closed
// retrospective for each of so many.
function readsWith(finished: number): number {
	const record = recordWithSessions();
	const cause = finishTask(record);
	finishDefect(record, cause);
	closeRetrospective(record);
	for (let done = 0; done < finished; done++) {
		finishTask(record);
	}
	// The project readings keep what they read: the first answer fills them.
	record.workSinceLast.getOf("AP");
	return readsOf(record.log, () => record.workSinceLast.getOf("AP"));
}

test("the log is read no more often for three work items finished than for one", () => {
	assert.equal(readsWith(3), readsWith(1));
});
