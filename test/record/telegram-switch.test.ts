import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

// The projects AP and XY, and the session 1 of AP. Every event is of one
// moment.
function recordWithProjects(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return record;
}

// The actor and the details of every telegram-switched event of a project,
// oldest first.
function turnsOf(record: PortalRecord, project = "AP"): readonly object[] {
	return record.log.getEvents(project).flatMap(turnOf);
}

function turnOf(event: RecordedEvent): readonly object[] {
	return event.kind === "telegram-switched"
		? [{ actor: event.actor, details: event.details }]
		: [];
}

// The feed's entries of a turn of the switch, newest first, without their
// time.
function turnsInFeed(record: PortalRecord, project = "AP"): readonly object[] {
	return record.activityFeed
		.getOf(project)
		.filter((entry) => entry.what === "telegram-switched")
		.map(({ at: _at, ...entry }) => entry);
}

test("a project that was never turned is off", () => {
	const record = recordWithProjects();

	assert.equal(record.telegramSwitch.isOn("AP"), false);
	assert.deepEqual(turnsOf(record), []);
});

test("turning it on makes it on, and adds one telegram-switched with who turned it", () => {
	const record = recordWithProjects();

	const changed = record.telegramSwitch.turn(
		{ project: "AP", on: true },
		sessionOne,
	);

	assert.equal(changed, true);
	assert.equal(record.telegramSwitch.isOn("AP"), true);
	assert.deepEqual(turnsOf(record), [
		{ actor: sessionOne, details: { on: true } },
	]);
});

test("turning it off after on makes it off, and the last turn is the one that holds", () => {
	const record = recordWithProjects();

	record.telegramSwitch.turn({ project: "AP", on: true }, sessionOne);
	const changed = record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(changed, true);
	assert.equal(record.telegramSwitch.isOn("AP"), false);
	assert.deepEqual(turnsOf(record), [
		{ actor: sessionOne, details: { on: true } },
		{ actor: api, details: { on: false } },
	]);

	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	assert.equal(record.telegramSwitch.isOn("AP"), true);
});

test("turning it on when it is on adds no telegram-switched", () => {
	const record = recordWithProjects();
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	const eventsBefore = record.log.getEvents("AP").length;

	const changed = record.telegramSwitch.turn(
		{ project: "AP", on: true },
		sessionOne,
	);

	assert.equal(changed, false);
	assert.equal(record.log.getEvents("AP").length, eventsBefore);
	assert.equal(record.telegramSwitch.isOn("AP"), true);
});

test("turning it off when it was never turned adds no telegram-switched", () => {
	const record = recordWithProjects();
	const eventsBefore = record.log.getEvents("AP").length;

	const changed = record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(changed, false);
	assert.equal(record.log.getEvents("AP").length, eventsBefore);
	assert.equal(record.telegramSwitch.isOn("AP"), false);
});

test("turning it off when it is off after a turn adds no telegram-switched", () => {
	const record = recordWithProjects();
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	const changed = record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(changed, false);
	assert.equal(turnsOf(record).length, 2);
});

test("a turn in one project leaves the other project as it was", () => {
	const record = recordWithProjects();

	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(record.telegramSwitch.isOn("XY"), false);
	assert.deepEqual(turnsOf(record, "XY"), []);

	record.telegramSwitch.turn({ project: "XY", on: true }, api);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(record.telegramSwitch.isOn("XY"), true);
	assert.equal(record.telegramSwitch.isOn("AP"), false);
});

test("a project that is not known is refused, and nothing is added", () => {
	const record = recordWithProjects();
	const eventsBefore = record.log.getAllEvents().length;

	assert.throws(
		() => record.telegramSwitch.turn({ project: "NO", on: true }, api),
		UnknownProjectError,
	);
	assert.throws(() => record.telegramSwitch.isOn("NO"), UnknownProjectError);
	assert.equal(record.log.getAllEvents().length, eventsBefore);
});

test("the feed has an entry for each turn, with on and who turned it, newest first", () => {
	const record = recordWithProjects();

	record.telegramSwitch.turn({ project: "AP", on: true }, sessionOne);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.deepEqual(turnsInFeed(record), [
		{ what: "telegram-switched", on: false },
		{ what: "telegram-switched", on: true, session: 1 },
	]);
	assert.deepEqual(turnsInFeed(record, "XY"), []);
});

test("a turn that changes nothing has no entry in the feed", () => {
	const record = recordWithProjects();
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	const entriesBefore = record.activityFeed.getOf("AP").length;

	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(record.activityFeed.getOf("AP").length, entriesBefore);
});

test("a turn leaves every other entry of the feed as it was", () => {
	const record = recordWithProjects();
	const item = record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	record.claims.begin({ item, session: 1 });
	record.claims.finish({ item, session: 1 });
	const before = record.activityFeed.getOf("AP");
	assert.equal(before.length, 4);

	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	const after = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what !== "telegram-switched");
	assert.deepEqual(after, before);
});
