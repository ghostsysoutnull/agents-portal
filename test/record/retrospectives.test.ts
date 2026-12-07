import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import type { Retrospective } from "../../src/record/retrospectives.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { WorkItemHeldError } from "../../src/record/work-item-held-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const DESCRIPTION = `An agent reads the project's record and changes how the agents work.

You get: the faults caught sorted into kinds, the changes made before judged, and at most three new changes to the agents' rules, each in a commit you can read and undo. Without it, the same kinds of fault come back from one work item to the next.`;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The projects AP and XY. AP has the task AP-1 and the sessions 1, 2 and 3,
// XY the session 1. Every session opened at noon. A session is dead after 30
// minutes of silence.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	for (let count = 0; count < 3; count++) {
		record.sessions.open({ project: "AP", agent: "Claude Code" });
	}
	record.sessions.open({ project: "XY", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function handoffBy(session: number) {
	return {
		project: "AP",
		session,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	};
}

// Every event of the project after the given number of events, without its
// sequence and its time.
function eventsAfter(
	record: PortalRecord,
	count: number,
	project = "AP",
): readonly object[] {
	return record.log
		.getEvents(project)
		.slice(count)
		.map(({ kind, actor, details }) => ({ kind, actor, details }));
}

function countOf(record: PortalRecord, project = "AP"): number {
	return record.log.getEvents(project).length;
}

// A retrospective with its time as text.
function withTimeText({ startedAt, ...retrospective }: Retrospective) {
	return { ...retrospective, startedAt: startedAt.toString() };
}

function readingOf(record: PortalRecord, project = "AP") {
	return record.retrospectives.getAll(project).map(withTimeText);
}

function bySession(session: number): Actor {
	return { kind: "session", session };
}

test("the first start creates retrospective 1 and its task, claimed by the session", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 1 });

	assert.equal(start.begun, "new");
	assert.deepEqual(withTimeText(start.retrospective), {
		number: 1,
		item: "AP-2",
		session: 1,
		startedAt: noon.add({ minutes: 5 }).toString(),
		status: "started",
		heldBy: 1,
	});
	assert.deepEqual(eventsAfter(record, before), [
		{
			kind: "item-created",
			actor: bySession(1),
			details: {
				item: "AP-2",
				kind: "task",
				title: "Retrospective 1",
				description: DESCRIPTION,
			},
		},
		{ kind: "item-claimed", actor: bySession(1), details: { item: "AP-2" } },
		{
			kind: "retrospective-started",
			actor: bySession(1),
			details: { retrospective: 1, item: "AP-2" },
		},
	]);
	const workItem = record.workItems.get("AP-2");
	assert.equal(workItem.title, "Retrospective 1");
	assert.equal(workItem.description, DESCRIPTION);
	assert.equal(workItem.kind, "task");
	assert.equal(workItem.status, "started");
	assert.equal(workItem.slice, undefined);
	assert.equal(workItem.epic, undefined);
	assert.equal(record.claims.findHolder("AP-2"), 1);
});

test("a second start by the session that holds it adds nothing, and is already held", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 1 });

	assert.equal(start.begun, "already-held");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.item, "AP-2");
	assert.equal(countOf(record), before);
});

test("after its holder claimed other work, a start takes it over with one claim", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "taken-over");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.item, "AP-2");
	assert.equal(start.retrospective.session, 1);
	assert.equal(start.retrospective.heldBy, 2);
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "item-claimed", actor: bySession(2), details: { item: "AP-2" } },
	]);
	assert.equal(record.retrospectives.getAll("AP").length, 1);
});

test("after its holder handed off, a start takes it over with one claim", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.handoffs.record(handoffBy(1));
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "taken-over");
	assert.equal(start.retrospective.number, 1);
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "item-claimed", actor: bySession(2), details: { item: "AP-2" } },
	]);
});

test("after its holder fell silent for 30 minutes, a start takes it over with one claim", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.atMinute(31);
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "taken-over");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.heldBy, 2);
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "item-claimed", actor: bySession(2), details: { item: "AP-2" } },
	]);
});

test("a start while another live session holds it is refused with the line of a refused claim, and adds nothing", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.atMinute(29);
	const before = countOf(record);

	assert.throws(
		() => record.retrospectives.start({ project: "AP", session: 2 }),
		(error: unknown) =>
			error instanceof WorkItemHeldError &&
			error.message ===
				"Work item AP-2 is held by session 1: claim another work item, or ask that session to finish or hand off.",
	);
	assert.equal(countOf(record), before);
	assert.equal(record.claims.findHolder("AP-2"), 1);
});

test("after its work item is finished, the next start is retrospective 2 with a work item of its own", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.finish({ item: "AP-2", session: 1 });

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "new");
	assert.equal(start.retrospective.number, 2);
	assert.equal(start.retrospective.item, "AP-3");
	assert.equal(record.workItems.get("AP-3").title, "Retrospective 2");
});

test("after its work item is archived, the next start is retrospective 2 with a work item of its own", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.archive.archiveWorkItem("AP-2", api);

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "new");
	assert.equal(start.retrospective.number, 2);
	assert.equal(start.retrospective.item, "AP-3");
});

test("an older retrospective brought back is never under way again", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.archive.archiveWorkItem("AP-2", api);
	record.retrospectives.start({ project: "AP", session: 2 });
	record.claims.finish({ item: "AP-3", session: 2 });
	record.archive.restoreWorkItem("AP-2", api);

	const start = record.retrospectives.start({ project: "AP", session: 3 });

	assert.equal(start.begun, "new");
	assert.equal(start.retrospective.number, 3);
	assert.equal(start.retrospective.item, "AP-4");
	assert.equal(record.claims.findHolder("AP-2"), undefined);
});

test("each project counts its own retrospectives", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.finish({ item: "AP-2", session: 1 });
	record.retrospectives.start({ project: "AP", session: 1 });
	const before = countOf(record, "XY");

	const start = record.retrospectives.start({ project: "XY", session: 1 });

	assert.equal(start.begun, "new");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.item, "XY-1");
	assert.equal(record.workItems.get("XY-1").title, "Retrospective 1");
	assert.equal(eventsAfter(record, before, "XY").length, 3);
	assert.equal(record.retrospectives.getAll("AP").length, 2);
	assert.equal(record.retrospectives.getAll("XY").length, 1);
});

test("a start ends the session's claim on another work item", () => {
	const record = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });

	record.retrospectives.start({ project: "AP", session: 1 });

	assert.equal(record.claims.findHolder("AP-1"), undefined);
	assert.deepEqual(
		record.claims.getHeld("AP").map(({ item, session }) => ({ item, session })),
		[{ item: "AP-2", session: 1 }],
	);
});

test("a start in a project that does not exist is refused, and adds nothing", () => {
	const record = recordWithSessions();
	const before = countOf(record);

	assert.throws(
		() => record.retrospectives.start({ project: "QQ", session: 1 }),
		UnknownProjectError,
	);
	assert.equal(countOf(record), before);
});

test("a start by a session the project does not have is refused, and adds nothing", () => {
	const record = recordWithSessions();
	const before = countOf(record, "XY");

	assert.throws(
		() => record.retrospectives.start({ project: "XY", session: 2 }),
		UnknownSessionError,
	);
	assert.equal(countOf(record, "XY"), before);
	assert.deepEqual(record.retrospectives.getAll("XY"), []);
});

test("a start by a session that has ended is refused, and adds nothing", () => {
	const record = recordWithSessions();
	record.handoffs.record(handoffBy(1));
	const before = countOf(record);

	assert.throws(
		() => record.retrospectives.start({ project: "AP", session: 1 }),
		SessionEndedError,
	);
	assert.equal(countOf(record), before);
});

test("a start by a session that has ended is refused even while another session holds it", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 2 });
	record.handoffs.record(handoffBy(1));

	assert.throws(
		() => record.retrospectives.start({ project: "AP", session: 1 }),
		SessionEndedError,
	);
});

test("a project with no retrospective reads an empty list", () => {
	const record = recordWithSessions();

	assert.deepEqual(record.retrospectives.getAll("AP"), []);
});

test("reading a project that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.throws(() => record.retrospectives.getAll("QQ"), UnknownProjectError);
});

test("the reading lists them by number, with the status and the holder of each work item now", () => {
	const record = recordWithSessions();
	record.atMinute(1);
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.finish({ item: "AP-2", session: 1 });
	record.atMinute(2);
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.archive.archiveWorkItem("AP-3", api);
	record.atMinute(3);
	record.retrospectives.start({ project: "AP", session: 2 });
	record.handoffs.record(handoffBy(2));
	record.atMinute(4);
	record.retrospectives.start({ project: "AP", session: 3 });

	assert.deepEqual(readingOf(record), [
		{
			number: 1,
			item: "AP-2",
			session: 1,
			startedAt: noon.add({ minutes: 1 }).toString(),
			status: "done",
		},
		{
			number: 2,
			item: "AP-3",
			session: 1,
			startedAt: noon.add({ minutes: 2 }).toString(),
			status: "archived",
		},
		{
			number: 3,
			item: "AP-4",
			session: 2,
			startedAt: noon.add({ minutes: 3 }).toString(),
			status: "started",
			heldBy: 3,
		},
	]);
});

test("an archived retrospective has no summary, whatever note its session added", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.notes.add(
		{ item: "AP-2", text: "A note." },
		{
			kind: "session",
			session: 1,
		},
	);
	record.claims.begin({ item: "AP-1", session: 1 });

	record.archive.archiveWorkItem("AP-2", api);

	const [retrospective] = record.retrospectives.getAll("AP");
	assert.equal(retrospective?.status, "archived");
	assert.equal(
		retrospective !== undefined && "summary" in retrospective,
		false,
	);
});

test("a retrospective under way that no session holds reads started, with no holder", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });

	const [retrospective] = record.retrospectives.getAll("AP");

	assert.equal(retrospective?.status, "started");
	assert.equal(retrospective !== undefined && "heldBy" in retrospective, false);
});

test("a retrospective keeps its number when its work item's title is edited", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.workItems.edit({ item: "AP-2", title: "Looking back" }, api);

	const start = record.retrospectives.start({ project: "AP", session: 1 });

	assert.equal(start.begun, "already-held");
	assert.equal(start.retrospective.number, 1);
});

test("retrospective-started is in no work item's history, and no entry of the feed", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });

	const history = record.workItems
		.getHistory("AP-2")
		.map((event: RecordedEvent) => event.kind);
	assert.deepEqual(history, ["item-created", "item-claimed"]);
	const feed = record.activityFeed
		.getOf("AP")
		.filter((entry) => "item" in entry && entry.item === "AP-2")
		.map((entry) => entry.what)
		.sort();
	assert.deepEqual(feed, ["item-claimed", "item-created"]);
});

test("the newest archived and brought back before a new start is taken over", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.archive.archiveWorkItem("AP-2", api);
	record.archive.restoreWorkItem("AP-2", api);
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(start.begun, "taken-over");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.item, "AP-2");
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "item-claimed", actor: bySession(2), details: { item: "AP-2" } },
	]);
});

test("in the record alone, the dead session that held it takes it over with its start", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.atMinute(31);
	const before = countOf(record);

	const start = record.retrospectives.start({ project: "AP", session: 1 });

	assert.equal(start.begun, "taken-over");
	assert.equal(start.retrospective.number, 1);
	assert.equal(start.retrospective.heldBy, 1);
	assert.deepEqual(eventsAfter(record, before), [
		{ kind: "item-claimed", actor: bySession(1), details: { item: "AP-2" } },
	]);
});

test("with a clock that moves, a new start answers the time the log recorded, as a reading right after does", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => {
			now = now.add({ milliseconds: 1 });
			return now;
		},
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });

	const start = record.retrospectives.start({ project: "AP", session: 1 });

	const started = record.log
		.getEvents("AP")
		.find((event) => event.kind === "retrospective-started");
	assert.equal(
		start.retrospective.startedAt.toString(),
		started?.at.toString(),
	);
	assert.deepEqual([withTimeText(start.retrospective)], readingOf(record));
});

test("a takeover ends the session's claim on another work item", () => {
	const record = recordWithSessions();
	record.retrospectives.start({ project: "AP", session: 1 });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.handoffs.record(handoffBy(1));
	record.claims.begin({ item: "AP-1", session: 2 });

	record.retrospectives.start({ project: "AP", session: 2 });

	assert.equal(record.claims.findHolder("AP-1"), undefined);
	assert.deepEqual(
		record.claims.getHeld("AP").map(({ item, session }) => ({ item, session })),
		[{ item: "AP-2", session: 2 }],
	);
});
