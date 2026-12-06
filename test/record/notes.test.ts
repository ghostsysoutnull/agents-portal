import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Notes } from "../../src/record/notes.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const session: Actor = { kind: "session", session: 7 };

type Setup = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly notes: Notes;
	readonly setTime: (instant: Temporal.Instant) => void;
};

// Two work items in the project AP, and one in the project XY.
function recordWithThreeWorkItems(): Setup {
	let now = noon;
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	for (const project of ["AP", "XY"]) {
		projects.create({ key: project, name: `The project ${project}` }, api);
		workItems.create(task(project, "The first work item"), api);
	}
	workItems.create(task("AP", "The second work item"), api);
	return {
		log,
		workItems,
		notes: new Notes(log, workItems),
		setTime: (instant) => {
			now = instant;
		},
	};
}

function task(project: string, title: string) {
	return { project, kind: "task", title, description: "" } as const;
}

test("a note is read back with its text and who wrote it", () => {
	const { notes } = recordWithThreeWorkItems();

	notes.add(
		{ item: "AP-1", text: "The tests pass, the docs are left." },
		session,
	);

	const read = notes.getAll("AP-1").map(({ text, actor }) => ({ text, actor }));
	assert.deepEqual(read, [
		{ text: "The tests pass, the docs are left.", actor: session },
	]);
});

test("a note's time is when it was added", () => {
	const { notes, setTime } = recordWithThreeWorkItems();
	setTime(noon.add({ minutes: 5 }));

	notes.add({ item: "AP-1", text: "Written five minutes after noon." }, api);

	const times = notes.getAll("AP-1").map((note) => note.at.toString());
	assert.deepEqual(times, ["2026-12-04T12:05:00Z"]);
});

test("a work item's notes are listed in the order they were added", () => {
	const { notes } = recordWithThreeWorkItems();

	notes.add({ item: "AP-1", text: "first" }, session);
	notes.add({ item: "AP-1", text: "second" }, api);
	notes.add({ item: "AP-1", text: "third" }, session);

	const texts = notes.getAll("AP-1").map((note) => note.text);
	assert.deepEqual(texts, ["first", "second", "third"]);
});

test("a work item's notes leave out the notes on other work items", () => {
	const { notes } = recordWithThreeWorkItems();
	notes.add({ item: "AP-1", text: "ours" }, session);
	notes.add({ item: "AP-2", text: "same project, another work item" }, session);
	notes.add({ item: "XY-1", text: "another project" }, session);

	const texts = notes.getAll("AP-1").map((note) => note.text);

	assert.deepEqual(texts, ["ours"]);
});

test("a work item with no notes has an empty list of them", () => {
	const { notes } = recordWithThreeWorkItems();

	assert.deepEqual(notes.getAll("AP-1"), []);
});

test("adding a note adds one note-added event to the work item's project", () => {
	const { log, notes } = recordWithThreeWorkItems();

	notes.add({ item: "XY-1", text: "Kept in the log." }, session);

	const added = log
		.getEvents("XY")
		.filter((event) => event.kind === "note-added")
		.map(({ actor, details }) => ({ actor, details }));
	assert.deepEqual(added, [
		{ actor: session, details: { item: "XY-1", text: "Kept in the log." } },
	]);
});

test("a note leaves the work item's status as it was", () => {
	const { notes, workItems } = recordWithThreeWorkItems();

	notes.add({ item: "AP-1", text: "A remark is not a claim." }, session);

	assert.equal(workItems.get("AP-1").status, "open");
});

test("a note on a work item that does not exist is refused", () => {
	const { notes } = recordWithThreeWorkItems();

	const add = () => notes.add({ item: "AP-9", text: "On nothing." }, session);

	assert.throws(add, UnknownWorkItemError);
});

test("listing the notes of a work item that does not exist is refused", () => {
	const { notes } = recordWithThreeWorkItems();

	assert.throws(() => notes.getAll("AP-9"), UnknownWorkItemError);
});

test("a second Notes on the same log reads what the first one added", () => {
	const { log, workItems, notes } = recordWithThreeWorkItems();
	notes.add({ item: "AP-1", text: "Read by the next session." }, session);

	const second = new Notes(log, workItems);

	const texts = second.getAll("AP-1").map((note) => note.text);
	assert.deepEqual(texts, ["Read by the next session."]);
});
