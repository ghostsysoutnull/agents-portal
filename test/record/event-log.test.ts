import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Clock } from "../../src/record/clock.ts";
import type { NewEvent, RecordedEvent } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

const bySession = {
	project: "AP",
	actor: { kind: "session", session: 7 },
} as const;

const itemCreated: NewEvent = {
	...bySession,
	kind: "item-created",
	details: {
		item: "AP-3",
		kind: "task",
		title: "The developer's first work item",
		description: "Shown on the work item's page.",
	},
};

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

function clockAt(instant: Temporal.Instant): Clock {
	return { now: () => instant };
}

function logOn(database: DatabaseSync): EventLog {
	return new EventLog(database, clockAt(noon));
}

function emptyLog(): EventLog {
	return logOn(new DatabaseSync(":memory:"));
}

function onlyEventOf(log: EventLog, project: string): RecordedEvent {
	const events = log.getEvents(project);
	assert.equal(events.length, 1);
	const [event] = events;
	assert.ok(event);
	return event;
}

test("an event is read back with its project, who did it, its kind and its details", () => {
	const log = emptyLog();

	log.add(itemClaimed);

	const { project, actor, kind, details } = onlyEventOf(log, "AP");
	assert.deepEqual({ project, actor, kind, details }, itemClaimed);
});

test("an event added by a caller of the API is read back as such", () => {
	const log = emptyLog();

	log.add({ ...itemClaimed, actor: { kind: "api" } });

	assert.deepEqual(onlyEventOf(log, "AP").actor, { kind: "api" });
});

test("an event's time is the clock's time when it was added", () => {
	let now = noon;
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });

	log.add(itemClaimed);
	now = noon.add({ minutes: 5 });
	log.add(itemClaimed);

	const times = log.getEvents("AP").map((event) => event.at.toString());
	assert.deepEqual(times, ["2026-12-04T12:00:00Z", "2026-12-04T12:05:00Z"]);
});

test("events are read back in the order they were added, numbered from 1", () => {
	const log = emptyLog();

	log.add(itemCreated);
	log.add(itemClaimed);
	log.add(itemFinished);

	const numbered = log
		.getEvents("AP")
		.map((event) => [event.sequence, event.kind]);
	assert.deepEqual(numbered, [
		[1, "item-created"],
		[2, "item-claimed"],
		[3, "item-finished"],
	]);
});

test("a project's events leave out the events of other projects", () => {
	const log = emptyLog();

	log.add(itemCreated);
	log.add({ ...itemClaimed, project: "XY" });
	log.add(itemFinished);

	const kinds = log.getEvents("AP").map((event) => event.kind);
	assert.deepEqual(kinds, ["item-created", "item-finished"]);
});

test("a project with no events has an empty list of events", () => {
	const log = emptyLog();

	assert.deepEqual(log.getEvents("AP"), []);
});

test("a second log on the same database reads what the first one added", () => {
	const database = new DatabaseSync(":memory:");
	logOn(database).add(itemClaimed);

	const second = logOn(database);

	assert.equal(onlyEventOf(second, "AP").kind, "item-claimed");
});

test("the database refuses to change an event", () => {
	const database = new DatabaseSync(":memory:");
	logOn(database).add(itemClaimed);

	const change = () => database.exec("UPDATE event SET kind = 'changed'");

	assert.throws(change, /add-only/);
});

test("the database refuses to remove an event", () => {
	const database = new DatabaseSync(":memory:");
	logOn(database).add(itemClaimed);

	const remove = () => database.exec("DELETE FROM event");

	assert.throws(remove, /add-only/);
});

test("the database refuses to replace an event", () => {
	const database = new DatabaseSync(":memory:");
	logOn(database).add(itemClaimed);

	const replace = () =>
		database.exec(
			"INSERT OR REPLACE INTO event (sequence, at, project, actor, kind, details) VALUES (1, '', '', '', 'replaced', '')",
		);

	assert.throws(replace, /add-only/);
});

test("the stored times sort in the order the events happened", () => {
	let now = noon;
	const database = new DatabaseSync(":memory:");
	const log = new EventLog(database, { now: () => now });

	log.add(itemClaimed);
	now = noon.add({ milliseconds: 500 });
	log.add(itemClaimed);

	const rows = database.prepare("SELECT sequence FROM event ORDER BY at").all();
	assert.deepEqual(
		rows.map((row) => row.sequence),
		[1, 2],
	);
});

test("all events, of every project, are read back in the order they were added", () => {
	const log = emptyLog();

	log.add(itemCreated);
	log.add({ ...itemClaimed, project: "XY" });
	log.add(itemFinished);

	const projects = log.getAllEvents().map((event) => event.project);
	assert.deepEqual(projects, ["AP", "XY", "AP"]);
});

test("a log with no events has an empty list of all events", () => {
	assert.deepEqual(emptyLog().getAllEvents(), []);
});

test("events added together are read back in the order they were given", () => {
	const log = emptyLog();

	log.addAll([itemCreated, itemClaimed]);

	const kinds = log.getEvents("AP").map((event) => event.kind);
	assert.deepEqual(kinds, ["item-created", "item-claimed"]);
});

test("when one of the events added together is refused, none of them is added", () => {
	const database = new DatabaseSync(":memory:");
	const log = logOn(database);
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = 'item-claimed'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);

	const addBoth = () => log.addAll([itemCreated, itemClaimed]);

	assert.throws(addBoth, /refused by the test/);
	assert.deepEqual(log.getEvents("AP"), []);
});

test("events are added again after a refusal", () => {
	const database = new DatabaseSync(":memory:");
	const log = logOn(database);
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = 'item-claimed'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
	assert.throws(() => log.addAll([itemCreated, itemClaimed]));

	log.addAll([itemCreated, itemFinished]);

	const kinds = log.getEvents("AP").map((event) => event.kind);
	assert.deepEqual(kinds, ["item-created", "item-finished"]);
});

test("the log tells the time of its clock", () => {
	const log = new EventLog(
		new DatabaseSync(":memory:"),
		clockAt(noon.add({ minutes: 5 })),
	);

	assert.equal(log.now().toString(), "2026-12-04T12:05:00Z");
});
