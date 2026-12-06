import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const api: Actor = { kind: "api" };

// Three hours behind UTC the whole year, so its day begins at 03:00 of UTC.
const SAO_PAULO = "America/Sao_Paulo";

const FRIDAY_NOON = "2026-12-04T12:00:00Z";

type Setup = PortalRecord & {
	// Sets the clock to the time given, as ISO 8601 text.
	readonly at: (time: string) => void;
	// Session 1 of the work item's project claims it and finishes it, both at
	// the clock's time.
	readonly finish: (item: string) => void;
	// The work items of AP done today, each as its id and when it was marked
	// done.
	readonly doneToday: () => readonly object[];
};

// The projects AP, with twelve tasks, and BP, with one, each with its session
// 1. The clock starts at a Friday noon, in the time zone given or in none.
function recordWithTasks(timeZone?: string): Setup {
	let now = Temporal.Instant.from(FRIDAY_NOON);
	const clock = {
		now: () => now,
		...(timeZone === undefined ? {} : { timeZone }),
	};
	const record = assembleRecord(new DatabaseSync(":memory:"), clock);
	createProject(record, "AP", 12);
	createProject(record, "BP", 1);
	return {
		...record,
		at: (time) => {
			now = Temporal.Instant.from(time);
		},
		finish: (item) => {
			record.claims.begin({ item, session: 1 });
			record.claims.finish({ item, session: 1 });
		},
		doneToday: () =>
			record.workItems
				.getDoneToday("AP")
				.map(({ id, doneAt }) => ({ id, doneAt: doneAt.toString() })),
	};
}

function createProject(record: PortalRecord, key: string, tasks: number): void {
	record.projects.create({ key, name: `The project ${key}` }, api);
	for (let number = 1; number <= tasks; number += 1) {
		record.workItems.create(
			{ project: key, kind: "task", title: `Task ${number}`, description: "" },
			api,
		);
	}
	record.sessions.open({ project: key, agent: "Claude Code" });
}

test("a project with nothing done has no work item done today", () => {
	const { doneToday } = recordWithTasks();

	assert.deepEqual(doneToday(), []);
});

test("a work item done today is answered with when it was marked done", () => {
	const { at, finish, doneToday } = recordWithTasks();
	at("2026-12-04T09:30:00Z");
	finish("AP-1");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), [
		{ id: "AP-1", doneAt: "2026-12-04T09:30:00Z" },
	]);
});

test("a work item done today is the whole work item as it is now", () => {
	const { finish, workItems } = recordWithTasks();
	finish("AP-1");
	workItems.edit({ item: "AP-1", title: "Renamed when done" }, api);

	const whole = workItems
		.getDoneToday("AP")
		.map(({ doneAt: _doneAt, ...workItem }) => workItem);

	assert.deepEqual(whole, [workItems.get("AP-1")]);
});

test("a work item done the day before is not done today", () => {
	const { at, finish, doneToday } = recordWithTasks();
	at("2026-12-03T23:59:59Z");
	finish("AP-1");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), []);
});

test("the work items done today are in the reverse of the order they were done", () => {
	const { at, finish, doneToday } = recordWithTasks();
	at("2026-12-04T08:00:00Z");
	finish("AP-2");
	at("2026-12-04T09:00:00Z");
	finish("AP-1");
	at("2026-12-04T10:00:00Z");
	finish("AP-3");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), [
		{ id: "AP-3", doneAt: "2026-12-04T10:00:00Z" },
		{ id: "AP-1", doneAt: "2026-12-04T09:00:00Z" },
		{ id: "AP-2", doneAt: "2026-12-04T08:00:00Z" },
	]);
});

test("of two work items done at one moment, the one done later comes first", () => {
	const { finish, doneToday } = recordWithTasks();
	finish("AP-2");
	finish("AP-1");

	assert.deepEqual(doneToday(), [
		{ id: "AP-1", doneAt: FRIDAY_NOON },
		{ id: "AP-2", doneAt: FRIDAY_NOON },
	]);
});

test("a work item done at the first moment of the day is done today", () => {
	const { at, finish, doneToday } = recordWithTasks();
	at("2026-12-04T00:00:00Z");
	finish("AP-1");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), [
		{ id: "AP-1", doneAt: "2026-12-04T00:00:00Z" },
	]);
});

test("the day begins at the first moment of the day in the clock's time zone", () => {
	const { at, finish, doneToday } = recordWithTasks(SAO_PAULO);
	at("2026-12-04T02:59:59Z");
	finish("AP-1");
	at("2026-12-04T03:00:00Z");
	finish("AP-2");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), [
		{ id: "AP-2", doneAt: "2026-12-04T03:00:00Z" },
	]);
});

test("a day that is the next in UTC and not in the clock's time zone is still today", () => {
	const { at, finish, doneToday } = recordWithTasks(SAO_PAULO);
	at("2026-12-04T20:00:00Z");
	finish("AP-1");
	at("2026-12-05T02:00:00Z");

	assert.deepEqual(doneToday(), [
		{ id: "AP-1", doneAt: "2026-12-04T20:00:00Z" },
	]);
});

test("a clock with no time zone counts the day in UTC", () => {
	const { at, finish, doneToday } = recordWithTasks();
	at("2026-12-04T02:59:59Z");
	finish("AP-1");
	at(FRIDAY_NOON);

	assert.deepEqual(doneToday(), [
		{ id: "AP-1", doneAt: "2026-12-04T02:59:59Z" },
	]);
});

test("the day after, no work item of the day before is done today", () => {
	const { at, finish, doneToday } = recordWithTasks();
	finish("AP-1");
	at("2026-12-05T00:00:00Z");

	assert.deepEqual(doneToday(), []);
});

test("every work item done today is answered, however many they are", () => {
	const { finish, doneToday } = recordWithTasks();
	for (let number = 1; number <= 12; number += 1) {
		finish(`AP-${number}`);
	}

	assert.equal(doneToday().length, 12);
});

test("an open and a started work item are not done today", () => {
	const { claims, finish, doneToday } = recordWithTasks();
	finish("AP-1");
	claims.begin({ item: "AP-2", session: 1 });

	assert.deepEqual(doneToday(), [{ id: "AP-1", doneAt: FRIDAY_NOON }]);
});

test("a work item of another project done today is not answered", () => {
	const { finish, doneToday, workItems } = recordWithTasks();
	finish("BP-1");

	assert.deepEqual(doneToday(), []);
	assert.deepEqual(
		workItems.getDoneToday("BP").map(({ id }) => id),
		["BP-1"],
	);
});

test("reading the work items done today adds no event", () => {
	const { finish, log, workItems } = recordWithTasks();
	finish("AP-1");
	const before = log.getEvents("AP").length;

	workItems.getDoneToday("AP");

	assert.equal(log.getEvents("AP").length, before);
});

test("the work items done today of a project that does not exist are refused", () => {
	const { workItems } = recordWithTasks();

	assert.throws(() => workItems.getDoneToday("XY"), UnknownProjectError);
});
