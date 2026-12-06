import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { CauseNotStatedError } from "../../src/record/cause-not-stated-error.ts";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Handoffs } from "../../src/record/handoffs.ts";
import { NotADefectError } from "../../src/record/not-a-defect-error.ts";
import { Notes } from "../../src/record/notes.ts";
import { Projects } from "../../src/record/projects.ts";
import { SectionTooLongError } from "../../src/record/section-too-long-error.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItemHeldError } from "../../src/record/work-item-held-error.ts";
import { WorkItemNeverClaimedError } from "../../src/record/work-item-never-claimed-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };
const SECTION_LIMIT = 1000;

const sections = {
	done: "Notes are built.",
	left: "Claims are half built.",
	learned: "The formatter also formats the docs.",
};

// A handoff by session 1 of the project AP that names no work item.
const plain = {
	project: "AP",
	session: 1,
	...sections,
	itemsDone: [],
	itemsLeft: [],
};

type Setup = {
	readonly database: DatabaseSync;
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly notes: Notes;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly handoffs: Handoffs;
	readonly setTime: (instant: Temporal.Instant) => void;
};

// The project AP has the tasks AP-1 and AP-2, the defect AP-3, and the
// sessions 1 and 2. The project XY has the task XY-1 and the session 1.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const database = new DatabaseSync(":memory:");
	const log = new EventLog(database, { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	const claims = new Claims({
		log,
		workItems,
		sessions,
		readings: readingsOf(log),
	});
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	for (const kind of ["task", "task", "defect"] as const) {
		const title = `A ${kind}`;
		workItems.create({ project: "AP", kind, title, description: "" }, api);
	}
	workItems.create(
		{ project: "XY", kind: "task", title: "Theirs", description: "" },
		api,
	);
	sessions.open({ project: "AP", agent: "Claude Code" });
	sessions.open({ project: "AP", agent: "Claude Code" });
	sessions.open({ project: "XY", agent: "Claude Code" });
	return {
		database,
		log,
		workItems,
		notes: new Notes(log, workItems),
		sessions,
		claims,
		handoffs: new Handoffs({ log, workItems, sessions, claims }),
		setTime: (instant) => {
			now = instant;
		},
	};
}

// The same record, after session 1 claimed AP-1 and then AP-2. It holds AP-2.
function recordWithTwoItemsClaimed(): Setup {
	const setup = recordWithTwoSessions();
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.claims.begin({ item: "AP-2", session: 1 });
	return setup;
}

// The same record, with the defect AP-3 held by session 1.
function recordWithDefectHeld(): Setup {
	const setup = recordWithTwoSessions();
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

function readBack(handoffs: Handoffs, project: string) {
	return handoffs.getAll(project).map(({ session, done, left, learned }) => ({
		session,
		done,
		left,
		learned,
	}));
}

test("a handoff is read back with its session and its three sections", () => {
	const { handoffs } = recordWithTwoSessions();

	handoffs.record(plain);

	assert.deepEqual(readBack(handoffs, "AP"), [{ session: 1, ...sections }]);
});

test("a handoff's time is when it was recorded", () => {
	const { handoffs, setTime } = recordWithTwoSessions();
	setTime(noon.add({ minutes: 5 }));

	handoffs.record(plain);

	const times = handoffs.getAll("AP").map((handoff) => handoff.at.toString());
	assert.deepEqual(times, ["2026-12-04T12:05:00Z"]);
});

test("a project's handoffs are listed newest first", () => {
	const { handoffs } = recordWithTwoSessions();

	handoffs.record(plain);
	handoffs.record({ ...plain, session: 2 });

	const order = handoffs.getAll("AP").map((handoff) => handoff.session);
	assert.deepEqual(order, [2, 1]);
});

test("a project's handoffs leave out those of other projects", () => {
	const { handoffs } = recordWithTwoSessions();
	handoffs.record(plain);

	handoffs.record({ ...plain, project: "XY" });

	assert.equal(handoffs.getAll("AP").length, 1);
});

test("a project with no handoffs has an empty list of them", () => {
	const { handoffs } = recordWithTwoSessions();

	assert.deepEqual(handoffs.getAll("AP"), []);
});

test("the handoffs of a project that does not exist are refused", () => {
	const { handoffs } = recordWithTwoSessions();

	assert.throws(() => handoffs.getAll("ZZ"), UnknownProjectError);
});

test("a session that has not handed off is live", () => {
	const { sessions } = recordWithTwoSessions();

	const session = sessions.get("AP", 1);

	assert.equal(session.state, "live");
	assert.equal("endedAt" in session, false);
});

test("a handoff ends the session", () => {
	const { handoffs, sessions } = recordWithTwoSessions();

	handoffs.record(plain);

	assert.equal(sessions.get("AP", 1).state, "ended");
});

test("a session ended when it handed off", () => {
	const { handoffs, sessions, setTime } = recordWithTwoSessions();
	setTime(noon.add({ minutes: 5 }));

	handoffs.record(plain);

	assert.equal(
		sessions.get("AP", 1).endedAt?.toString(),
		"2026-12-04T12:05:00Z",
	);
});

test("a handoff leaves the other sessions live", () => {
	const { handoffs, sessions } = recordWithTwoSessions();

	handoffs.record(plain);

	assert.equal(sessions.get("AP", 2).state, "live");
});

test("a handoff ends the session's claim", () => {
	const { claims, handoffs } = recordWithTwoItemsClaimed();

	handoffs.record(plain);

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("a work item held at a handoff that does not mark it done stays started", () => {
	const { handoffs, workItems } = recordWithTwoItemsClaimed();

	handoffs.record(plain);

	assert.equal(workItems.get("AP-2").status, "started");
});

test("a work item held at a handoff is free for another session afterwards", () => {
	const { claims, handoffs } = recordWithTwoItemsClaimed();
	handoffs.record(plain);

	claims.begin({ item: "AP-2", session: 2 });

	const held = claims.getHeld("AP").map(({ item, session }) => [item, session]);
	assert.deepEqual(held, [["AP-2", 2]]);
});

test("a handoff marks done the work item its session holds", () => {
	const { handoffs, workItems } = recordWithTwoItemsClaimed();

	handoffs.record({ ...plain, itemsDone: [{ item: "AP-2" }] });

	assert.equal(workItems.get("AP-2").status, "done");
});

test("a handoff marks done a work item its session claimed earlier", () => {
	const { handoffs, workItems } = recordWithTwoItemsClaimed();

	handoffs.record({
		...plain,
		itemsDone: [{ item: "AP-1" }, { item: "AP-2" }],
	});

	const statuses = workItems.getAll("AP").map((workItem) => workItem.status);
	assert.deepEqual(statuses, ["done", "done", "open"]);
});

test("a handoff that marks done a work item its session never claimed is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-1" }] });

	assert.throws(record, WorkItemNeverClaimedError);
});

test("a handoff that marks done a work item another session holds is refused", () => {
	const { claims, handoffs } = recordWithTwoItemsClaimed();
	claims.begin({ item: "AP-1", session: 2 });

	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-1" }] });

	assert.throws(record, WorkItemHeldError);
});

test("a handoff that marks done a work item that does not exist is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-9" }] });

	assert.throws(record, UnknownWorkItemError);
});

test("a handoff may name a work item its session finished earlier, and finishes it once", () => {
	const { claims, handoffs, log } = recordWithTwoItemsClaimed();
	claims.finish({ item: "AP-2", session: 1 });

	handoffs.record({ ...plain, itemsDone: [{ item: "AP-2" }] });

	const finishes = log
		.getEvents("AP")
		.filter((event) => event.kind === "item-finished");
	assert.equal(finishes.length, 1);
});

test("a defect marked done at a handoff is read back with its cause", () => {
	const { handoffs, workItems } = recordWithDefectHeld();

	handoffs.record({ ...plain, itemsDone: [{ item: "AP-3", cause: "AP-1" }] });

	const { status, cause } = workItems.get("AP-3");
	assert.deepEqual({ status, cause }, { status: "done", cause: "AP-1" });
});

test("a defect marked done at a handoff with its cause said to be unknown has no cause", () => {
	const { handoffs, workItems } = recordWithDefectHeld();

	handoffs.record({
		...plain,
		itemsDone: [{ item: "AP-3", cause: "unknown" }],
	});

	const defect = workItems.get("AP-3");
	assert.equal(defect.status, "done");
	assert.equal("cause" in defect, false);
});

test("a handoff that marks a defect done without stating its cause is refused", () => {
	const { handoffs } = recordWithDefectHeld();

	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-3" }] });

	assert.throws(record, CauseNotStatedError);
});

test("a handoff that states a cause for a work item that is not a defect is refused", () => {
	const { handoffs } = recordWithTwoItemsClaimed();

	const record = () =>
		handoffs.record({
			...plain,
			itemsDone: [{ item: "AP-2", cause: "AP-1" }],
		});

	assert.throws(record, NotADefectError);
});

test("what a handoff leaves on a work item is kept as a note on it, written by the session", () => {
	const { handoffs, notes } = recordWithTwoSessions();

	handoffs.record({
		...plain,
		itemsLeft: [{ item: "AP-2", text: "The refusal is not tested yet." }],
	});

	const kept = notes.getAll("AP-2").map(({ text, actor }) => ({ text, actor }));
	assert.deepEqual(kept, [
		{ text: "The refusal is not tested yet.", actor: sessionOne },
	]);
});

test("a handoff that leaves a note on a work item that does not exist is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () =>
		handoffs.record({ ...plain, itemsLeft: [{ item: "AP-9", text: "Lost." }] });

	assert.throws(record, UnknownWorkItemError);
});

test("a handoff that marks done a work item of another project is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "XY-1" }] });

	assert.throws(record, UnknownWorkItemError);
});

test("a handoff that leaves a note on a work item of another project is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () =>
		handoffs.record({
			...plain,
			itemsLeft: [{ item: "XY-1", text: "Stray." }],
		});

	assert.throws(record, UnknownWorkItemError);
});

test("a refused handoff adds nothing to another project", () => {
	const { handoffs, log } = recordWithTwoSessions();
	const before = log.getEvents("XY").length;

	assert.throws(() =>
		handoffs.record({
			...plain,
			itemsLeft: [{ item: "XY-1", text: "Stray." }],
		}),
	);

	assert.equal(log.getEvents("XY").length, before);
});

test("a work item named twice among the items done is finished once", () => {
	const { handoffs, log } = recordWithTwoItemsClaimed();

	handoffs.record({
		...plain,
		itemsDone: [{ item: "AP-2" }, { item: "AP-2" }],
	});

	const finishes = log
		.getEvents("AP")
		.filter((event) => event.kind === "item-finished");
	assert.equal(finishes.length, 1);
});

test("a handoff adds its events in order, with the handoff itself last", () => {
	const { handoffs, log } = recordWithDefectHeld();
	const before = log.getEvents("AP").length;

	handoffs.record({
		...plain,
		itemsDone: [{ item: "AP-3", cause: "AP-1" }],
		itemsLeft: [{ item: "AP-2", text: "Not started." }],
	});

	const added = log
		.getEvents("AP")
		.slice(before)
		.map(({ actor, kind, details }) => ({ actor, kind, details }));
	assert.deepEqual(added, [
		{
			actor: sessionOne,
			kind: "cause-recorded",
			details: { item: "AP-3", cause: "AP-1" },
		},
		{ actor: sessionOne, kind: "item-finished", details: { item: "AP-3" } },
		{
			actor: sessionOne,
			kind: "note-added",
			details: { item: "AP-2", text: "Not started." },
		},
		{ actor: sessionOne, kind: "handoff-recorded", details: sections },
	]);
});

test("a refused handoff marks no work item done", () => {
	const { handoffs, workItems } = recordWithTwoItemsClaimed();
	const record = () =>
		handoffs.record({
			...plain,
			itemsDone: [{ item: "AP-2" }, { item: "AP-9" }],
		});

	assert.throws(record);

	assert.equal(workItems.get("AP-2").status, "started");
});

test("a refused handoff leaves the session live", () => {
	const { handoffs, sessions } = recordWithTwoSessions();

	assert.throws(() =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-9" }] }),
	);

	assert.equal(sessions.get("AP", 1).state, "live");
});

test("a handoff that cannot be recorded marks no work item done", () => {
	const { database, handoffs, workItems } = recordWithTwoItemsClaimed();
	refuseEventsOfKind(database, "handoff-recorded");
	const record = () =>
		handoffs.record({ ...plain, itemsDone: [{ item: "AP-2" }] });

	assert.throws(record, /refused by the test/);

	assert.equal(workItems.get("AP-2").status, "started");
});

test("a section at the size limit is accepted", () => {
	const { handoffs } = recordWithTwoSessions();
	const atTheLimit = "x".repeat(SECTION_LIMIT);

	handoffs.record({ ...plain, learned: atTheLimit });

	assert.equal(handoffs.getAll("AP")[0]?.learned, atTheLimit);
});

for (const section of ["done", "left", "learned"] as const) {
	test(`a handoff whose "${section}" section is over the size limit is refused`, () => {
		const { handoffs } = recordWithTwoSessions();
		const overTheLimit = "x".repeat(SECTION_LIMIT + 1);

		const record = () => handoffs.record({ ...plain, [section]: overTheLimit });

		assert.throws(record, SectionTooLongError);
	});
}

test("a second handoff by the same session is refused", () => {
	const { handoffs } = recordWithTwoSessions();
	handoffs.record(plain);

	assert.throws(() => handoffs.record(plain), SessionEndedError);
});

test("a handoff by a session that does not exist is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () => handoffs.record({ ...plain, session: 9 });

	assert.throws(record, UnknownSessionError);
});

test("a handoff in a project that does not exist is refused", () => {
	const { handoffs } = recordWithTwoSessions();

	const record = () => handoffs.record({ ...plain, project: "ZZ" });

	assert.throws(record, UnknownProjectError);
});

test("a claim by a session that handed off is refused", () => {
	const { claims, handoffs } = recordWithTwoSessions();
	handoffs.record(plain);

	const claim = () => claims.begin({ item: "AP-1", session: 1 });

	assert.throws(claim, SessionEndedError);
});

test("a claim on a new work item by a session that handed off is refused", () => {
	const { claims, handoffs } = recordWithTwoSessions();
	handoffs.record(plain);

	const claim = () =>
		claims.beginOnNewItem(
			{ project: "AP", kind: "task", title: "Too late", description: "" },
			1,
		);

	assert.throws(claim, SessionEndedError);
});

test("a finish by a session that handed off is refused", () => {
	const { claims, handoffs } = recordWithTwoItemsClaimed();
	handoffs.record(plain);

	const finish = () => claims.finish({ item: "AP-2", session: 1 });

	assert.throws(finish, SessionEndedError);
});

test("a second Handoffs on the same log reads what the first one recorded", () => {
	const { claims, handoffs, log, sessions, workItems } =
		recordWithTwoSessions();
	handoffs.record(plain);

	const second = new Handoffs({ log, workItems, sessions, claims });

	assert.deepEqual(readBack(second, "AP"), [{ session: 1, ...sections }]);
});
