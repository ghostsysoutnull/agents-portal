import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { CauseNotStatedError } from "../../src/record/cause-not-stated-error.ts";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { InvalidCauseError } from "../../src/record/invalid-cause-error.ts";
import { NotADefectError } from "../../src/record/not-a-defect-error.ts";
import { Notes } from "../../src/record/notes.ts";
import { Projects } from "../../src/record/projects.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItemNotHeldError } from "../../src/record/work-item-not-held-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = {
	readonly database: DatabaseSync;
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly notes: Notes;
	readonly claims: Claims;
};

// The project AP has the tasks AP-1 and AP-2, the defects AP-3 and AP-4, and
// the sessions 1 and 2. The project XY has the task XY-1.
function recordWithTasksAndDefects(): Setup {
	const database = new DatabaseSync(":memory:");
	const log = new EventLog(database, { now: () => noon });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	for (const kind of ["task", "task", "defect", "defect"] as const) {
		const title = `A ${kind}`;
		workItems.create({ project: "AP", kind, title, description: "" }, api);
	}
	workItems.create(
		{ project: "XY", kind: "task", title: "Theirs", description: "" },
		api,
	);
	sessions.open({ project: "AP", agent: "Claude Code" });
	sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		database,
		log,
		workItems,
		notes: new Notes(log, workItems),
		claims: new Claims({ log, workItems, sessions, readings: readingsOf(log) }),
	};
}

// The same record, with AP-1 held by session 1.
function recordWithTaskHeld(): Setup {
	const setup = recordWithTasksAndDefects();
	setup.claims.begin({ item: "AP-1", session: 1 });
	return setup;
}

// The same record, with the defect AP-3 held by session 1.
function recordWithDefectHeld(): Setup {
	const setup = recordWithTasksAndDefects();
	setup.claims.begin({ item: "AP-3", session: 1 });
	return setup;
}

function refuseEventsOfKind(database: DatabaseSync, kind: string): void {
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = '${kind}'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
}

function addedSince(log: EventLog, before: number) {
	return log
		.getEvents("AP")
		.slice(before)
		.map(({ actor, kind, details }) => ({ actor, kind, details }));
}

test("a finished work item is done", () => {
	const { claims, workItems } = recordWithTaskHeld();

	claims.finish({ item: "AP-1", session: 1 });

	assert.equal(workItems.get("AP-1").status, "done");
});

test("finishing a work item ends the claim on it", () => {
	const { claims } = recordWithTaskHeld();

	claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("a finish with nothing to say adds one item-finished event, done by the session", () => {
	const { claims, log } = recordWithTaskHeld();
	const before = log.getEvents("AP").length;

	claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(addedSince(log, before), [
		{ actor: sessionOne, kind: "item-finished", details: { item: "AP-1" } },
	]);
});

test("a closing note is kept as a note on the work item, written by the session", () => {
	const { claims, notes } = recordWithTaskHeld();

	claims.finish({ item: "AP-1", session: 1, closingNote: "Checked by hand." });

	const kept = notes.getAll("AP-1").map(({ text, actor }) => ({ text, actor }));
	assert.deepEqual(kept, [{ text: "Checked by hand.", actor: sessionOne }]);
});

test("a finish with no closing note adds no note", () => {
	const { claims, notes } = recordWithTaskHeld();

	claims.finish({ item: "AP-1", session: 1 });

	assert.deepEqual(notes.getAll("AP-1"), []);
});

test("a finish that cannot be recorded leaves no closing note behind", () => {
	const { claims, database, notes } = recordWithTaskHeld();
	refuseEventsOfKind(database, "item-finished");
	const finish = () =>
		claims.finish({ item: "AP-1", session: 1, closingNote: "Never kept." });

	assert.throws(finish, /refused by the test/);

	assert.deepEqual(notes.getAll("AP-1"), []);
});

test("a finish by a session that does not hold the work item is refused", () => {
	const { claims } = recordWithTaskHeld();

	const finish = () => claims.finish({ item: "AP-1", session: 2 });

	assert.throws(finish, WorkItemNotHeldError);
});

test("a finish of a work item that nobody holds is refused", () => {
	const { claims } = recordWithTaskHeld();

	const finish = () => claims.finish({ item: "AP-2", session: 1 });

	assert.throws(finish, WorkItemNotHeldError);
});

test("a refused finish leaves the work item started and held", () => {
	const { claims, workItems } = recordWithTaskHeld();

	assert.throws(() => claims.finish({ item: "AP-1", session: 2 }));

	assert.equal(workItems.get("AP-1").status, "started");
	assert.equal(claims.getHeld("AP").length, 1);
});

test("a second finish of the same work item is refused", () => {
	const { claims } = recordWithTaskHeld();
	claims.finish({ item: "AP-1", session: 1 });

	const finishAgain = () => claims.finish({ item: "AP-1", session: 1 });

	assert.throws(finishAgain, WorkItemNotHeldError);
});

test("a finish of a work item that does not exist is refused", () => {
	const { claims } = recordWithTaskHeld();

	const finish = () => claims.finish({ item: "AP-9", session: 1 });

	assert.throws(finish, UnknownWorkItemError);
});

test("a finish by a session that does not exist is refused", () => {
	const { claims } = recordWithTaskHeld();

	const finish = () => claims.finish({ item: "AP-1", session: 9 });

	assert.throws(finish, UnknownSessionError);
});

test("a session that finished its work item can claim another", () => {
	const { claims } = recordWithTaskHeld();
	claims.finish({ item: "AP-1", session: 1 });

	claims.begin({ item: "AP-2", session: 1 });

	const held = claims.getHeld("AP").map((claim) => claim.item);
	assert.deepEqual(held, ["AP-2"]);
});

test("a finished defect is read back with the work item that caused it", () => {
	const { claims, workItems } = recordWithDefectHeld();

	claims.finish({ item: "AP-3", session: 1, cause: "AP-1" });

	assert.equal(workItems.get("AP-3").cause, "AP-1");
});

test("a defect can be caused by another defect", () => {
	const { claims, workItems } = recordWithDefectHeld();

	claims.finish({ item: "AP-3", session: 1, cause: "AP-4" });

	assert.equal(workItems.get("AP-3").cause, "AP-4");
});

test("a finish with a note and a cause adds the note, the cause and then the finish", () => {
	const { claims, log } = recordWithDefectHeld();
	const before = log.getEvents("AP").length;

	claims.finish({
		item: "AP-3",
		session: 1,
		closingNote: "A missing check.",
		cause: "AP-1",
	});

	assert.deepEqual(addedSince(log, before), [
		{
			actor: sessionOne,
			kind: "note-added",
			details: { item: "AP-3", text: "A missing check." },
		},
		{
			actor: sessionOne,
			kind: "cause-recorded",
			details: { item: "AP-3", cause: "AP-1" },
		},
		{ actor: sessionOne, kind: "item-finished", details: { item: "AP-3" } },
	]);
});

test("a defect finished with its cause said to be unknown is done", () => {
	const { claims, workItems } = recordWithDefectHeld();

	claims.finish({ item: "AP-3", session: 1, cause: "unknown" });

	assert.equal(workItems.get("AP-3").status, "done");
});

test("a defect finished with its cause said to be unknown has no cause", () => {
	const { claims, log, workItems } = recordWithDefectHeld();
	const before = log.getEvents("AP").length;

	claims.finish({ item: "AP-3", session: 1, cause: "unknown" });

	assert.equal(workItems.get("AP-3").cause, undefined);
	assert.deepEqual(
		addedSince(log, before).map((event) => event.kind),
		["item-finished"],
	);
});

test("a finish of a defect that does not state its cause is refused", () => {
	const { claims } = recordWithDefectHeld();

	const finish = () => claims.finish({ item: "AP-3", session: 1 });

	assert.throws(finish, CauseNotStatedError);
});

test("a defect whose finish was refused stays started and held", () => {
	const { claims, workItems } = recordWithDefectHeld();

	assert.throws(() => claims.finish({ item: "AP-3", session: 1 }));

	assert.equal(workItems.get("AP-3").status, "started");
	assert.equal(claims.getHeld("AP").length, 1);
});

test("a cause stated for a work item that is not a defect is refused", () => {
	const { claims } = recordWithTaskHeld();

	const finish = () =>
		claims.finish({ item: "AP-1", session: 1, cause: "AP-2" });

	assert.throws(finish, NotADefectError);
});

test("a cause that does not exist is refused", () => {
	const { claims } = recordWithDefectHeld();

	const finish = () =>
		claims.finish({ item: "AP-3", session: 1, cause: "AP-9" });

	assert.throws(finish, UnknownWorkItemError);
});

test("a defect that names itself as its cause is refused", () => {
	const { claims } = recordWithDefectHeld();

	const finish = () =>
		claims.finish({ item: "AP-3", session: 1, cause: "AP-3" });

	assert.throws(finish, InvalidCauseError);
});

test("a cause in another project is refused", () => {
	const { claims } = recordWithDefectHeld();

	const finish = () =>
		claims.finish({ item: "AP-3", session: 1, cause: "XY-1" });

	assert.throws(finish, InvalidCauseError);
});
