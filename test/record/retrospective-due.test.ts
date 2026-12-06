import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, WorkItemKind } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

// The projects AP and XY, with the sessions 1 and 2 of AP and the session 1
// of XY, and no work item. Every event is of one moment.
function recordWithSessions(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return record;
}

function create(
	record: PortalRecord,
	kind: WorkItemKind,
	project = "AP",
): string {
	return record.workItems.create(
		{ project, kind, title: `A ${kind}`, description: "" },
		api,
	);
}

// Creates so many tasks, and has the session claim and finish each.
function finishTasks(
	record: PortalRecord,
	count: number,
	{ project = "AP", session = 1 } = {},
): void {
	for (let done = 0; done < count; done++) {
		const item = create(record, "task", project);
		record.claims.begin({ item, session });
		record.claims.finish({ item, session });
	}
}

// Creates a defect, and has the session claim and finish it with the cause.
function finishDefect(record: PortalRecord, cause: string, session = 1): void {
	const item = create(record, "defect");
	record.claims.begin({ item, session });
	record.claims.finish({ item, session, cause });
}

// Starts a retrospective for session 1 and finishes its work item.
function closeRetrospective(record: PortalRecord): void {
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	record.claims.finish({ item: retrospective.item, session: 1 });
}

test("with no retrospective, 9 work items finished are not due", () => {
	const record = recordWithSessions();
	finishTasks(record, 9);

	assert.equal(record.retrospectives.findDue("AP"), undefined);
});

test("with no retrospective, the 10th work item finished makes one due, since the project began", () => {
	const record = recordWithSessions();
	finishTasks(record, 10);

	assert.deepEqual(record.retrospectives.findDue("AP"), { finished: 10 });
});

test("a defect finished with a cause makes one due, and the finished work items are not given", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	finishDefect(record, cause);

	assert.deepEqual(record.retrospectives.findDue("AP"), { causes: 1 });
});

test("a defect finished with the cause unknown does not make one due", () => {
	const record = recordWithSessions();
	finishDefect(record, "unknown");

	assert.equal(record.retrospectives.findDue("AP"), undefined);
});

test("two defects with a cause count two", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	finishDefect(record, cause);
	finishDefect(record, cause);

	assert.deepEqual(record.retrospectives.findDue("AP"), { causes: 2 });
});

test("when both signs hold, both counts are given", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	finishTasks(record, 9);
	finishDefect(record, cause);

	assert.deepEqual(record.retrospectives.findDue("AP"), {
		finished: 10,
		causes: 1,
	});
});

test("work items finished before the newest retrospective's start do not count", () => {
	const record = recordWithSessions();
	finishTasks(record, 12);
	closeRetrospective(record);
	finishTasks(record, 9);

	assert.equal(record.retrospectives.findDue("AP"), undefined);
});

test("counted from the newest retrospective, the 10th makes one due since its number", () => {
	const record = recordWithSessions();
	closeRetrospective(record);
	closeRetrospective(record);
	finishTasks(record, 10);

	assert.deepEqual(record.retrospectives.findDue("AP"), {
		finished: 10,
		since: 2,
	});
});

test("never due while one is under way, and what was finished during it counts once it is closed", () => {
	const record = recordWithSessions();
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	finishTasks(record, 10, { session: 2 });

	assert.equal(record.retrospectives.findDue("AP"), undefined);

	record.claims.finish({ item: retrospective.item, session: 1 });

	assert.deepEqual(record.retrospectives.findDue("AP"), {
		finished: 10,
		since: 1,
	});
});

test("the retrospective's own work item is not counted", () => {
	const record = recordWithSessions();
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	finishTasks(record, 9, { session: 2 });
	record.claims.finish({ item: retrospective.item, session: 1 });

	assert.equal(record.retrospectives.findDue("AP"), undefined);
});

test("an older retrospective's work item finished after a newer start is not counted", () => {
	const record = recordWithSessions();
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	finishTasks(record, 1, { session: 1 });
	record.archive.archiveWorkItem(retrospective.item, api);
	closeRetrospective(record);
	record.archive.restoreWorkItem(retrospective.item, api);
	record.claims.begin({ item: retrospective.item, session: 2 });
	record.claims.finish({ item: retrospective.item, session: 2 });
	finishTasks(record, 9);

	assert.equal(record.retrospectives.findDue("AP"), undefined);

	finishTasks(record, 1);

	assert.deepEqual(record.retrospectives.findDue("AP"), {
		finished: 10,
		since: 2,
	});
});

test("a retrospective's work item edited to a defect and finished with a cause is not counted", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	record.workItems.edit({ item: retrospective.item, kind: "defect" }, api);
	record.claims.finish({ item: retrospective.item, session: 1, cause });

	assert.equal(record.retrospectives.findDue("AP"), undefined);
});

test("a newest retrospective that was archived is still the mark", () => {
	const record = recordWithSessions();
	finishTasks(record, 10);
	const { retrospective } = record.retrospectives.start({
		project: "AP",
		session: 1,
	});
	finishTasks(record, 1, { session: 1 });
	record.archive.archiveWorkItem(retrospective.item, api);
	finishTasks(record, 8);

	assert.equal(record.retrospectives.findDue("AP"), undefined);

	finishTasks(record, 1);

	assert.deepEqual(record.retrospectives.findDue("AP"), {
		finished: 10,
		since: 1,
	});
});

test("work items finished by a handoff count", () => {
	const record = recordWithSessions();
	finishTasks(record, 9);
	const item = create(record, "task");
	record.claims.begin({ item, session: 2 });
	record.handoffs.record({
		project: "AP",
		session: 2,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item }],
		itemsLeft: [],
	});

	assert.deepEqual(record.retrospectives.findDue("AP"), { finished: 10 });
});

test("each project counts its own", () => {
	const record = recordWithSessions();
	finishTasks(record, 10);
	finishTasks(record, 9, { project: "XY" });

	assert.equal(record.retrospectives.findDue("XY"), undefined);
	assert.deepEqual(record.retrospectives.findDue("AP"), { finished: 10 });
});

test("the briefing's part is the due when one is due", () => {
	const record = recordWithSessions();
	closeRetrospective(record);
	finishTasks(record, 10);

	assert.deepEqual(record.retrospectives.findForBriefing("AP"), {
		due: { finished: 10, since: 1 },
	});
});

test("the briefing's part names the one under way and its holder", () => {
	const record = recordWithSessions();
	closeRetrospective(record);
	record.retrospectives.start({ project: "AP", session: 2 });

	assert.deepEqual(record.retrospectives.findForBriefing("AP"), {
		underWay: { number: 2, heldBy: 2 },
	});
});

test("the briefing's part names the one under way with no holder after its holder claimed other work", () => {
	const record = recordWithSessions();
	finishTasks(record, 10);
	record.retrospectives.start({ project: "AP", session: 1 });
	const item = create(record, "task");
	record.claims.begin({ item, session: 1 });

	assert.deepEqual(record.retrospectives.findForBriefing("AP"), {
		underWay: { number: 1 },
	});
});

test("the briefing's part is nothing when none is due and none is under way", () => {
	const record = recordWithSessions();
	closeRetrospective(record);
	finishTasks(record, 3);

	assert.equal(record.retrospectives.findForBriefing("AP"), undefined);
});

test("a project that does not exist is refused by both", () => {
	const record = recordWithSessions();

	assert.throws(() => record.retrospectives.findDue("QQ"), UnknownProjectError);
	assert.throws(
		() => record.retrospectives.findForBriefing("QQ"),
		UnknownProjectError,
	);
});

test("a defect marked done by a handoff with a cause counts", () => {
	const record = recordWithSessions();
	const cause = create(record, "task");
	const item = create(record, "defect");
	record.claims.begin({ item, session: 2 });
	record.handoffs.record({
		project: "AP",
		session: 2,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item, cause }],
		itemsLeft: [],
	});

	assert.deepEqual(record.retrospectives.findDue("AP"), { causes: 1 });
});

test("the briefing's part names the one under way, not the due, when 10 were finished during it", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	finishTasks(record, 10, { session: 2 });

	assert.deepEqual(record.retrospectives.findForBriefing("AP"), {
		underWay: { number: 1, heldBy: 1 },
	});
});
