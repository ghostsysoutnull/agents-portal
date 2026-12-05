import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const MINUTE = 60_000;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// Files a defect now and answers with its id.
	readonly fileDefect: () => string;
};

// The project AP has the tasks AP-1 and AP-2, created at noon, and the
// sessions 1 and 2, opened at noon. Session 1 holds AP-1 since noon.
function recordWithTaskHeld(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const title of ["The first task", "The second task"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: "AP-1", session: 1 });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		fileDefect: () =>
			record.workItems.create(
				{
					project: "AP",
					kind: "defect",
					title: "A fault in done work",
					description: "",
				},
				api,
			),
	};
}

// Session 2 claims the defect and finishes it, naming its cause.
function fixBySessionTwo(
	{ claims }: Setup,
	defect: string,
	cause: string,
): void {
	claims.begin({ item: defect, session: 2 });
	claims.finish({ item: defect, session: 2, cause });
}

test("a defect lived from when its cause was marked done to when it was created", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(10);
	setup.claims.finish({ item: "AP-1", session: 1 });
	setup.atMinute(40);
	const defect = setup.fileDefect();
	setup.atMinute(55);

	fixBySessionTwo(setup, defect, "AP-1");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, 30 * MINUTE);
});

test("a defect whose cause was marked done by a handoff lived from that handoff", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(10);
	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [{ item: "AP-1" }],
		itemsLeft: [],
	});
	setup.atMinute(40);
	const defect = setup.fileDefect();

	fixBySessionTwo(setup, defect, "AP-1");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, 30 * MINUTE);
});

test("a defect whose cause is unknown has no life", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(10);
	setup.claims.finish({ item: "AP-1", session: 1 });
	setup.atMinute(40);
	const defect = setup.fileDefect();

	fixBySessionTwo(setup, defect, "unknown");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, undefined);
});

test("a defect whose cause is not recorded yet has no life", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(10);
	setup.claims.finish({ item: "AP-1", session: 1 });
	setup.atMinute(40);

	const defect = setup.fileDefect();

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, undefined);
});

test("a defect created before its cause was marked done has no life", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(5);
	const defect = setup.fileDefect();
	setup.atMinute(10);
	setup.claims.finish({ item: "AP-1", session: 1 });
	setup.atMinute(20);

	fixBySessionTwo(setup, defect, "AP-1");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, undefined);
});

test("a defect created at the very moment its cause was marked done lived no time", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(10);
	setup.claims.finish({ item: "AP-1", session: 1 });
	const defect = setup.fileDefect();
	setup.atMinute(20);

	fixBySessionTwo(setup, defect, "AP-1");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, 0);
});

test("a defect whose cause is not done has no life", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(40);
	const defect = setup.fileDefect();

	fixBySessionTwo(setup, defect, "AP-2");

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, undefined);
});
