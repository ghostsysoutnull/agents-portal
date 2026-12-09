import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownEpicError } from "../../src/record/unknown-epic-error.ts";
import { UnknownSliceError } from "../../src/record/unknown-slice-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };
const sliceTwo = { project: "AP", slice: 2 };
const epicOne = { project: "AP", epic: 1 };

const ARCHIVING_KINDS = new Set([
	"slice-archived",
	"slice-restored",
	"epic-archived",
	"epic-restored",
]);

type Setup = PortalRecord & {
	// Session 1 claims the work item and finishes it.
	readonly finish: (item: string) => void;
	// The numbers of the project AP's slices, as the list has them.
	readonly getSliceNumbers: () => readonly number[];
	// The kind, the actor and the details of every archiving and bringing
	// back of a slice or an epic of the project AP, oldest first.
	readonly getArchivings: () => readonly object[];
	// The number of events of the project AP.
	readonly countEvents: () => number;
};

// The project AP has the slices 1 to 3, the epics 1 and 2, the tasks AP-1 to
// AP-5 in no slice and no epic, and the session 1. The project XY has the
// slice 1, the epic 1 and the task XY-1.
function recordWithGroups(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "AP", "XY"]) {
		record.slices.create(
			{ project, title: "You see a thing", description: "" },
			api,
		);
	}
	for (const project of ["AP", "AP", "XY"]) {
		record.epics.create({ project, title: "Quality", description: "" }, api);
	}
	for (const project of ["AP", "AP", "AP", "AP", "AP", "XY"]) {
		record.workItems.create(
			{ project, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		finish: (item) => {
			record.claims.begin({ item, session: 1 });
			record.claims.finish({ item, session: 1 });
		},
		getSliceNumbers: () => record.slices.getAll("AP").map(numberOf),
		getArchivings: () => record.log.getEvents("AP").flatMap(archivingOf),
		countEvents: () => record.log.getEvents("AP").length,
	};
}

function numberOf({ number }: { readonly number: number }): number {
	return number;
}

function archivingOf({ kind, actor, details }: RecordedEvent): object[] {
	return ARCHIVING_KINDS.has(kind) ? [{ kind, actor, details }] : [];
}

// Fails unless the call is refused with the line, and nothing was recorded.
function assertRefused(setup: Setup, call: () => void, line: string): void {
	const eventsBefore = setup.countEvents();
	assert.throws(call, { message: line });
	assert.equal(setup.countEvents(), eventsBefore);
}

// Places the work items in slice 2, finishes them, and archives slice 2.
function archiveSliceTwoWithDone(setup: Setup, items: readonly string[]): void {
	for (const item of items) {
		setup.workItems.place({ item, slice: 2 }, api);
		setup.finish(item);
	}
	setup.archive.archiveSlice(sliceTwo, api);
}

test("an archived slice leaves the project's slices, is among its archived ones and is still read by its number", () => {
	const setup = recordWithGroups();
	const before = setup.slices.get(sliceTwo);

	setup.archive.archiveSlice(sliceTwo, api);

	assert.deepEqual(setup.getSliceNumbers(), [1, 3]);
	assert.deepEqual(setup.slices.getArchived("AP").map(numberOf), [2]);
	assert.deepEqual(setup.slices.get(sliceTwo), before);
});

test("an archived epic leaves the project's epics, is among its archived ones and is still read by its number", () => {
	const setup = recordWithGroups();
	const before = setup.epics.get(epicOne);

	setup.archive.archiveEpic(epicOne, api);

	assert.deepEqual(setup.epics.getAll("AP").map(numberOf), [2]);
	assert.deepEqual(setup.epics.getArchived("AP").map(numberOf), [1]);
	assert.deepEqual(setup.epics.get(epicOne), before);
});

test("a project with nothing archived has no archived slices and no archived epics", () => {
	const setup = recordWithGroups();

	assert.deepEqual(setup.slices.getArchived("AP"), []);
	assert.deepEqual(setup.epics.getArchived("AP"), []);
});

test("archiving and bringing back record the slice or the epic and who did it", () => {
	const setup = recordWithGroups();

	setup.archive.archiveSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, sessionOne);
	setup.archive.restoreSlice(sliceTwo, sessionOne);
	setup.archive.restoreEpic(epicOne, api);

	assert.deepEqual(setup.getArchivings(), [
		{ kind: "slice-archived", actor: api, details: { slice: 2 } },
		{ kind: "epic-archived", actor: sessionOne, details: { epic: 1 } },
		{ kind: "slice-restored", actor: sessionOne, details: { slice: 2 } },
		{ kind: "epic-restored", actor: api, details: { epic: 1 } },
	]);
});

test("archiving an archived slice or epic records nothing", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, api);
	const eventsBefore = setup.countEvents();

	setup.archive.archiveSlice(sliceTwo, sessionOne);
	setup.archive.archiveEpic(epicOne, sessionOne);

	assert.equal(setup.countEvents(), eventsBefore);
});

test("bringing back a slice or an epic that is not archived records nothing", () => {
	const setup = recordWithGroups();
	const eventsBefore = setup.countEvents();

	setup.archive.restoreSlice(sliceTwo, api);
	setup.archive.restoreEpic(epicOne, api);

	assert.equal(setup.countEvents(), eventsBefore);
});

test("a slice that holds one work item not done is refused, naming it", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);

	assertRefused(
		setup,
		() => setup.archive.archiveSlice(sliceTwo, api),
		"Slice 2 holds AP-3, which is not done: take it out or archive it first.",
	);
});

test("a slice that holds several work items not done is refused, naming each in the order created", () => {
	const setup = recordWithGroups();
	for (const item of ["AP-4", "AP-1", "AP-3"]) {
		setup.workItems.place({ item, slice: 2 }, api);
	}
	setup.claims.begin({ item: "AP-4", session: 1 });

	assertRefused(
		setup,
		() => setup.archive.archiveSlice(sliceTwo, api),
		"Slice 2 holds AP-1, AP-3 and AP-4, which are not done: take them out or archive them first.",
	);
});

test("a slice that holds a started work item no session holds is refused", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.claims.begin({ item: "AP-3", session: 1 });
	setup.claims.release("AP-3", api);

	assertRefused(
		setup,
		() => setup.archive.archiveSlice(sliceTwo, api),
		"Slice 2 holds AP-3, which is not done: take it out or archive it first.",
	);
});

test("an epic that holds two work items not done is refused, naming both", () => {
	const setup = recordWithGroups();
	setup.workItems.placeInEpic({ item: "AP-2", epic: 1 }, api);
	setup.workItems.placeInEpic({ item: "AP-5", epic: 1 }, api);

	assertRefused(
		setup,
		() => setup.archive.archiveEpic(epicOne, api),
		"Epic 1 holds AP-2 and AP-5, which are not done: take them out or archive them first.",
	);
});

test("a slice whose work items are done or archived is archived, and they stay in it", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);
	setup.finish("AP-1");
	setup.archive.archiveWorkItem("AP-2", api);

	setup.archive.archiveSlice(sliceTwo, api);

	assert.equal(setup.workItems.get("AP-1").slice, 2);
	assert.equal(setup.workItems.get("AP-2").slice, 2);
	assert.deepEqual(setup.getSliceNumbers(), [1, 3]);
});

test("an archived slice reads archived, with its work items and counts as before", () => {
	const setup = recordWithGroups();
	archiveSliceTwoWithDone(setup, ["AP-1"]);

	const standing = setup.sliceStandings.getOf(sliceTwo);

	assert.equal(standing.state, "archived");
	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 1 });
	assert.deepEqual(
		standing.workItems.map(({ id }) => id),
		["AP-1"],
	);
});

test("an archived epic reads archived", () => {
	const setup = recordWithGroups();

	setup.archive.archiveEpic(epicOne, api);

	assert.equal(setup.epicStandings.getOf(epicOne).state, "archived");
});

test("the standings of a project's slices and epics leave the archived ones out", () => {
	const setup = recordWithGroups();

	setup.archive.archiveSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, api);

	assert.deepEqual(
		setup.sliceStandings.getAll("AP").map(({ group }) => group.number),
		[1, 3],
	);
	assert.deepEqual(
		setup.epicStandings.getAll("AP").map(({ group }) => group.number),
		[2],
	);
});

test("a slice brought back is among the project's slices again, with the state its work items give", () => {
	const setup = recordWithGroups();
	archiveSliceTwoWithDone(setup, ["AP-1"]);

	setup.archive.restoreSlice(sliceTwo, api);

	assert.deepEqual(setup.slices.getArchived("AP"), []);
	assert.equal(setup.sliceStandings.getOf(sliceTwo).state, "to-be-checked");
	assert.ok(setup.getSliceNumbers().includes(2));
});

test("a slice brought back goes last in the order of the slices", () => {
	const setup = recordWithGroups();
	setup.slices.setOrder({ project: "AP", slices: [3, 2, 1] }, api);
	setup.archive.archiveSlice(sliceTwo, api);

	setup.archive.restoreSlice(sliceTwo, api);

	assert.deepEqual(setup.getSliceNumbers(), [3, 1, 2]);
});

test("a slice brought back before any order was set goes last too", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice({ project: "AP", slice: 1 }, api);

	setup.archive.restoreSlice({ project: "AP", slice: 1 }, api);

	assert.deepEqual(setup.getSliceNumbers(), [2, 3, 1]);
});

test("a slice or an epic created after an archived one gets a number never used", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice({ project: "AP", slice: 3 }, api);
	setup.archive.archiveEpic({ project: "AP", epic: 2 }, api);

	const slice = setup.slices.create(
		{ project: "AP", title: "You see more", description: "" },
		api,
	);
	const epic = setup.epics.create(
		{ project: "AP", title: "Cost", description: "" },
		api,
	);

	assert.equal(slice, 4);
	assert.equal(epic, 3);
});

test("the order of the slices leaves an archived slice out", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice(sliceTwo, api);

	setup.slices.setOrder({ project: "AP", slices: [3, 1] }, api);

	assert.deepEqual(setup.getSliceNumbers(), [3, 1]);
});

test("an order that names an archived slice is refused, with the slice under Not a slice", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice(sliceTwo, api);

	assertRefused(
		setup,
		() => setup.slices.setOrder({ project: "AP", slices: [3, 2, 1] }, api),
		"The order must name every slice of the project that is not archived, once. Not a slice: 2.",
	);
});

test("a work item placed in an archived slice is refused, a done one too", () => {
	const setup = recordWithGroups();
	setup.finish("AP-4");
	setup.archive.archiveSlice(sliceTwo, api);

	for (const item of ["AP-3", "AP-4"]) {
		assertRefused(
			setup,
			() => setup.workItems.place({ item, slice: 2 }, api),
			"Slice 2 is archived: restore it first.",
		);
	}
});

test("a work item placed in the archived slice it is in already is refused", () => {
	const setup = recordWithGroups();
	archiveSliceTwoWithDone(setup, ["AP-1"]);

	assertRefused(
		setup,
		() => setup.workItems.place({ item: "AP-1", slice: 2 }, api),
		"Slice 2 is archived: restore it first.",
	);
});

test("a work item placed in an archived epic is refused", () => {
	const setup = recordWithGroups();
	setup.archive.archiveEpic(epicOne, api);

	assertRefused(
		setup,
		() => setup.workItems.placeInEpic({ item: "AP-3", epic: 1 }, api),
		"Epic 1 is archived: restore it first.",
	);
});

test("a work item created in an archived slice or epic is refused", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, api);
	const newTask = { project: "AP", kind: "task" as const, description: "" };

	assertRefused(
		setup,
		() => setup.workItems.create({ ...newTask, title: "A", slice: 2 }, api),
		"Slice 2 is archived: restore it first.",
	);
	assertRefused(
		setup,
		() => setup.workItems.create({ ...newTask, title: "B", epic: 1 }, api),
		"Epic 1 is archived: restore it first.",
	);
});

test("a work item is taken out of an archived slice, or moved from it to another", () => {
	const setup = recordWithGroups();
	archiveSliceTwoWithDone(setup, ["AP-1", "AP-2"]);

	setup.workItems.takeOutOfSlice("AP-1", api);
	setup.workItems.place({ item: "AP-2", slice: 3 }, api);

	assert.equal(setup.workItems.get("AP-1").slice, undefined);
	assert.equal(setup.workItems.get("AP-2").slice, 3);
});

test("an archived work item in an archived slice is not brought back", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.archive.archiveWorkItem("AP-3", api);
	setup.archive.archiveSlice(sliceTwo, api);

	assertRefused(
		setup,
		() => setup.archive.restoreWorkItem("AP-3", api),
		"AP-3 is in slice 2, which is archived: take it out or restore slice 2 first.",
	);
	assert.equal(setup.workItems.get("AP-3").status, "archived");
});

test("an archived work item in an archived epic is not brought back", () => {
	const setup = recordWithGroups();
	setup.workItems.placeInEpic({ item: "AP-3", epic: 1 }, api);
	setup.archive.archiveWorkItem("AP-3", api);
	setup.archive.archiveEpic(epicOne, api);

	assertRefused(
		setup,
		() => setup.archive.restoreWorkItem("AP-3", api),
		"AP-3 is in epic 1, which is archived: take it out or restore epic 1 first.",
	);
});

test("when a work item's slice and epic are both archived, the refusal names the slice", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-3", epic: 1 }, api);
	setup.archive.archiveWorkItem("AP-3", api);
	setup.archive.archiveSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, api);

	assertRefused(
		setup,
		() => setup.archive.restoreWorkItem("AP-3", api),
		"AP-3 is in slice 2, which is archived: take it out or restore slice 2 first.",
	);
});

test("an archived work item taken out of an archived slice is brought back", () => {
	const setup = recordWithGroups();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.archive.archiveWorkItem("AP-3", api);
	setup.archive.archiveSlice(sliceTwo, api);
	setup.workItems.takeOutOfSlice("AP-3", api);

	setup.archive.restoreWorkItem("AP-3", api);

	assert.equal(setup.workItems.get("AP-3").status, "open");
});

test("an edit of an archived slice is taken", () => {
	const setup = recordWithGroups();
	setup.archive.archiveSlice(sliceTwo, api);

	setup.slices.edit({ ...sliceTwo, title: "You see another thing" }, api);

	assert.equal(setup.slices.get(sliceTwo).title, "You see another thing");
});

test("archiving a slice or an epic of one project leaves another project's alone", () => {
	const setup = recordWithGroups();

	setup.archive.archiveSlice({ project: "AP", slice: 1 }, api);
	setup.archive.archiveEpic({ project: "AP", epic: 1 }, api);

	assert.deepEqual(setup.slices.getAll("XY").map(numberOf), [1]);
	assert.deepEqual(setup.epics.getAll("XY").map(numberOf), [1]);
	assert.deepEqual(setup.slices.getArchived("XY"), []);
});

test("archiving or bringing back a slice or an epic the project lacks is refused", () => {
	const setup = recordWithGroups();
	const calls = [
		() => setup.archive.archiveSlice({ project: "AP", slice: 9 }, api),
		() => setup.archive.restoreSlice({ project: "AP", slice: 9 }, api),
	];
	for (const call of calls) {
		assert.throws(call, UnknownSliceError);
	}
	assert.throws(
		() => setup.archive.archiveEpic({ project: "XY", epic: 2 }, api),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.archive.restoreEpic({ project: "XY", epic: 2 }, api),
		UnknownEpicError,
	);
});

test("the feed lists an archiving and a bringing back, with the slice or the epic, its title and the session", () => {
	const setup = recordWithGroups();

	setup.archive.archiveSlice(sliceTwo, sessionOne);
	setup.archive.restoreSlice(sliceTwo, api);
	setup.archive.archiveEpic(epicOne, sessionOne);
	setup.archive.restoreEpic(epicOne, api);

	const entries = setup.activityFeed
		.getOf("AP")
		.slice(0, 4)
		.map(({ at: _at, ...entry }) => entry);
	assert.deepEqual(entries, [
		{ what: "epic-restored", epic: 1, epicTitle: "Quality" },
		{ what: "epic-archived", session: 1, epic: 1, epicTitle: "Quality" },
		{ what: "slice-restored", slice: 2, sliceTitle: "You see a thing" },
		{
			what: "slice-archived",
			session: 1,
			slice: 2,
			sliceTitle: "You see a thing",
		},
	]);
});
