import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { NewEvent, RecordedEvent } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";

// How the log is read: it keeps the events it has read, asks the file only
// for the ones it has not kept yet, and hands out nothing that can be changed.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

const bySession = {
	project: "AP",
	actor: { kind: "session", session: 7 },
} as const;

const itemClaimed: NewEvent = {
	...bySession,
	kind: "item-claimed",
	details: { item: "AP-3" },
};

const itemFinished: NewEvent = {
	...bySession,
	kind: "item-finished",
	details: { item: "AP-3" },
};

const orderSet: NewEvent = {
	...bySession,
	kind: "order-set",
	details: { items: ["AP-3", "AP-4"] },
};

const pushRecorded: NewEvent = {
	...bySession,
	kind: "push-recorded",
	details: { commits: ["c1"], branches: [{ name: "main", remote: "origin" }] },
};

const commitRecorded: NewEvent = {
	...bySession,
	kind: "commit-recorded",
	details: {
		commit: "c1",
		parents: [],
		message: "AP-3: a commit",
		author: "A developer",
		at: "2026-12-04T11:00:00Z",
		names: [],
		branch: { name: "main" },
	},
};

const inAnotherProject: NewEvent = { ...itemClaimed, project: "XY" };

function logOn(database: DatabaseSync): EventLog {
	return new EventLog(database, { now: () => noon });
}

function emptyLog(): EventLog {
	return logOn(new DatabaseSync(":memory:"));
}

function logWith(...events: readonly NewEvent[]): EventLog {
	const log = emptyLog();
	log.addAll(events);
	return log;
}

// A log whose database refuses a claim, so that events added together with
// one are refused together.
function logRefusingClaims(): EventLog {
	const database = new DatabaseSync(":memory:");
	const log = logOn(database);
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = 'item-claimed'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
	return log;
}

// The one event of a log that holds one event, as a thing the test may try
// to change.
function onlyEventOf(log: EventLog): Record<string, unknown> {
	const [event] = log.getEvents("AP");
	assert.ok(event);
	return event as unknown as Record<string, unknown>;
}

function detailsOf(log: EventLog): Record<string, unknown[]> {
	return onlyEventOf(log).details as Record<string, unknown[]>;
}

test("two reads of a project with nothing added between them answer the same list", () => {
	const log = logWith(itemClaimed);

	assert.equal(log.getEvents("AP"), log.getEvents("AP"));
});

test("two reads of every project with nothing added between them answer the same list", () => {
	const log = logWith(itemClaimed, inAnotherProject);

	assert.equal(log.getAllEvents(), log.getAllEvents());
});

test("two reads of a project with no events answer the same list", () => {
	const log = emptyLog();

	assert.equal(log.getEvents("AP"), log.getEvents("AP"));
});

test("after an event is added, a project's read answers a new list that ends with it", () => {
	const log = logWith(itemClaimed);
	const before = log.getEvents("AP");

	log.add(itemFinished);

	const after = log.getEvents("AP");
	assert.notEqual(after, before);
	assert.deepEqual(
		after.map((event) => event.kind),
		["item-claimed", "item-finished"],
	);
});

test("after an event is added, the read of every project answers a new list that ends with it", () => {
	const log = logWith(itemClaimed);
	const before = log.getAllEvents();

	log.add(inAnotherProject);

	const after = log.getAllEvents();
	assert.notEqual(after, before);
	assert.deepEqual(
		after.map((event) => event.project),
		["AP", "XY"],
	);
});

test("a list answered before an event was added keeps its length", () => {
	const log = logWith(itemClaimed);
	const ofProject = log.getEvents("AP");
	const ofEvery = log.getAllEvents();

	log.add(itemFinished);
	log.getEvents("AP");
	log.getAllEvents();

	assert.equal(ofProject.length, 1);
	assert.equal(ofEvery.length, 1);
});

test("an event is the same object in the list after an event was added", () => {
	const log = logWith(itemClaimed);
	const [ofProject] = log.getEvents("AP");
	const [ofEvery] = log.getAllEvents();

	log.add(itemFinished);

	assert.ok(ofProject);
	assert.equal(log.getEvents("AP")[0], ofProject);
	assert.equal(log.getAllEvents()[0], ofEvery);
});

test("an event in a project's list is the same object in the list of every project", () => {
	const log = logWith(inAnotherProject, itemClaimed);

	const [ofProject] = log.getEvents("AP");

	assert.ok(ofProject);
	assert.equal(log.getAllEvents()[1], ofProject);
});

test("an event added to another project leaves a project's list the same object", () => {
	const log = logWith(itemClaimed);
	const before = log.getEvents("AP");

	log.add(inAnotherProject);

	assert.equal(log.getEvents("AP"), before);
});

test("an event added to another project gives the events of every project a new list", () => {
	const log = logWith(itemClaimed);
	const before = log.getAllEvents();

	log.add(inAnotherProject);

	assert.notEqual(log.getAllEvents(), before);
});

test("an event that a second log adds after the first has read is in the first log's next read, once", () => {
	const database = new DatabaseSync(":memory:");
	const first = logOn(database);
	first.add(itemClaimed);
	first.getEvents("AP");

	logOn(database).add(itemFinished);

	const kindsOf = (events: readonly RecordedEvent[]) =>
		events.map((event) => event.kind);
	assert.deepEqual(kindsOf(first.getEvents("AP")), [
		"item-claimed",
		"item-finished",
	]);
	assert.deepEqual(kindsOf(first.getEvents("AP")), [
		"item-claimed",
		"item-finished",
	]);
	assert.deepEqual(kindsOf(first.getAllEvents()), [
		"item-claimed",
		"item-finished",
	]);
});

test("an event that a second log adds is in the first log's read of every project", () => {
	const database = new DatabaseSync(":memory:");
	const first = logOn(database);
	first.add(itemClaimed);
	first.getAllEvents();

	logOn(database).add(inAnotherProject);

	assert.deepEqual(
		first.getAllEvents().map((event) => event.project),
		["AP", "XY"],
	);
});

test("an event that a second log adds to another project leaves the first log's list of a project the same object", () => {
	const database = new DatabaseSync(":memory:");
	const first = logOn(database);
	first.add(itemClaimed);
	const before = first.getEvents("AP");

	logOn(database).add(inAnotherProject);

	assert.equal(first.getEvents("AP"), before);
	assert.equal(first.getEvents("XY").length, 1);
});

test("an event first read by the read of every project is in the project's next list, a new one", () => {
	const log = logWith(itemClaimed);
	const before = log.getEvents("AP");

	log.add(itemFinished);
	log.getAllEvents();

	const after = log.getEvents("AP");
	assert.notEqual(after, before);
	assert.deepEqual(
		after.map((event) => event.kind),
		["item-claimed", "item-finished"],
	);
});

test("an event first read by a project's read is in the next list of every project, a new one", () => {
	const log = logWith(itemClaimed);
	const before = log.getAllEvents();

	log.add(itemFinished);
	log.getEvents("AP");

	const after = log.getAllEvents();
	assert.notEqual(after, before);
	assert.deepEqual(
		after.map((event) => event.kind),
		["item-claimed", "item-finished"],
	);
});

test("a project's list cannot be added to", () => {
	const log = logWith(itemClaimed);
	const events = log.getEvents("AP") as RecordedEvent[];
	const [event] = events;
	assert.ok(event);

	assert.throws(() => events.push(event), TypeError);
	assert.equal(log.getEvents("AP").length, 1);
});

test("the list of every project cannot be added to", () => {
	const log = logWith(itemClaimed);
	const events = log.getAllEvents() as RecordedEvent[];
	const [event] = events;
	assert.ok(event);

	assert.throws(() => events.push(event), TypeError);
	assert.equal(log.getAllEvents().length, 1);
});

test("the list of a project with no events cannot be added to", () => {
	const log = logWith(inAnotherProject);
	const [event] = log.getEvents("XY");
	assert.ok(event);
	const events = log.getEvents("AP") as RecordedEvent[];

	assert.throws(() => events.push(event), TypeError);
	assert.equal(log.getEvents("AP").length, 0);
});

test("the list of every project of a log with no events cannot be added to", () => {
	const other = logWith(itemClaimed);
	const [event] = other.getEvents("AP");
	assert.ok(event);
	const events = emptyLog().getAllEvents() as RecordedEvent[];

	assert.throws(() => events.push(event), TypeError);
});

test("an event cannot be given another kind", () => {
	const log = logWith(itemClaimed);
	const event = onlyEventOf(log);

	assert.throws(() => {
		event.kind = "item-finished";
	}, TypeError);
	assert.equal(onlyEventOf(log).kind, "item-claimed");
});

test("who did an event cannot be changed", () => {
	const log = logWith(itemClaimed);
	const actor = onlyEventOf(log).actor as Record<string, unknown>;

	assert.throws(() => {
		actor.session = 8;
	}, TypeError);
	assert.deepEqual(onlyEventOf(log).actor, { kind: "session", session: 7 });
});

test("an event's details cannot be changed", () => {
	const log = logWith(itemClaimed);
	const details = onlyEventOf(log).details as Record<string, unknown>;

	assert.throws(() => {
		details.item = "AP-4";
	}, TypeError);
	assert.deepEqual(onlyEventOf(log).details, { item: "AP-3" });
});

test("a list inside an event's details cannot be added to", () => {
	const log = logWith(orderSet);
	const { items } = detailsOf(log);
	assert.ok(items);

	assert.throws(() => items.push("AP-5"), TypeError);
	assert.deepEqual(onlyEventOf(log).details, { items: ["AP-3", "AP-4"] });
});

test("an object inside an event's details cannot be changed", () => {
	const log = logWith(commitRecorded);
	const branch = onlyEventOf(log).details as Record<string, unknown>;
	const named = branch.branch as Record<string, unknown>;

	assert.throws(() => {
		named.name = "other";
	}, TypeError);
	assert.equal(named.name, "main");
});

test("an object in a list inside an event's details cannot be changed", () => {
	const log = logWith(pushRecorded);
	const [branch] = detailsOf(log).branches as Record<string, unknown>[];
	assert.ok(branch);

	assert.throws(() => {
		branch.name = "other";
	}, TypeError);
	assert.equal(branch.name, "main");
});

test("after events refused together, a project's read answers the same list as before", () => {
	const log = logRefusingClaims();
	log.add(itemFinished);
	const before = log.getEvents("AP");

	assert.throws(() => log.addAll([orderSet, itemClaimed]));

	assert.equal(log.getEvents("AP"), before);
});

test("after events refused together, the read of every project answers the same list as before", () => {
	const log = logRefusingClaims();
	log.add(itemFinished);
	const before = log.getAllEvents();

	assert.throws(() => log.addAll([orderSet, itemClaimed]));

	assert.equal(log.getAllEvents(), before);
});

test("an event added after a refusal is read once, after the events kept before", () => {
	const log = logRefusingClaims();
	log.add(itemFinished);
	log.getEvents("AP");
	assert.throws(() => log.addAll([orderSet, itemClaimed]));

	log.add(orderSet);

	assert.deepEqual(
		log.getEvents("AP").map((event) => event.kind),
		["item-finished", "order-set"],
	);
});

// A log that has read its two events, and its database with the rule against
// removing taken away, as a hand at the file would have to.
function readLogOpenToRemoving(): { log: EventLog; database: DatabaseSync } {
	const database = new DatabaseSync(":memory:");
	const log = logOn(database);
	log.addAll([itemClaimed, itemFinished]);
	log.getEvents("AP");
	database.exec("DROP TRIGGER event_no_delete");
	return { log, database };
}

test("an event taken out of the file by hand stays in the next read", () => {
	const { log, database } = readLogOpenToRemoving();
	const before = log.getEvents("AP");

	database.exec("DELETE FROM event WHERE sequence = 1");

	assert.equal(log.getEvents("AP"), before);
	assert.equal(log.getAllEvents().length, 2);
});

test("an event put into the file by hand under a free lower number is not read", () => {
	const { log, database } = readLogOpenToRemoving();
	const before = log.getEvents("AP");
	database.exec("DELETE FROM event WHERE sequence = 1");

	database.exec(`
		INSERT INTO event (sequence, at, project, actor, kind, details)
		VALUES (1, '2026-12-04T12:00:00.000000000Z', 'AP', '{"kind":"api"}',
			'item-finished', '{"item":"AP-9"}')
	`);

	assert.equal(log.getEvents("AP"), before);
});
