import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { UnknownEpicError } from "../../src/record/unknown-epic-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSliceError } from "../../src/record/unknown-slice-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };
const epicTwo = { project: "AP", epic: 2 };
const aTask = {
	project: "AP",
	kind: "task",
	title: "A task",
	description: "",
} as const;

type Setup = PortalRecord & {
	// The details of every item-placed-in-epic event of the project AP, oldest
	// first.
	readonly getEpicPlacings: () => readonly object[];
	// The kinds of the events of the project AP added since so many, oldest
	// first.
	readonly getKindsSince: (count: number) => readonly string[];
	readonly getEventCount: () => number;
	// Session 1 claims the work item and finishes it.
	readonly finish: (item: string) => void;
};

// The project AP has the epics 1 to 3, the slices 1 to 3, the tasks AP-1 to
// AP-4 in no epic and no slice, and the session 1. The project XY has the
// epic 1 and the task XY-1.
function recordWithEpicsAndWorkItems(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "AP", "XY"]) {
		record.epics.create({ project, title: "A purpose", description: "" }, api);
	}
	for (const _each of [1, 2, 3]) {
		record.slices.create(
			{ project: "AP", title: "You see a thing", description: "" },
			api,
		);
	}
	for (const project of ["AP", "AP", "AP", "AP", "XY"]) {
		record.workItems.create({ ...aTask, project }, api);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const getEvents = () => record.log.getEvents("AP");
	return {
		...record,
		getEpicPlacings: () => getEvents().flatMap(epicPlacingOf),
		getKindsSince: (count) =>
			getEvents()
				.slice(count)
				.map((event) => event.kind),
		getEventCount: () => getEvents().length,
		finish: (item) => {
			record.claims.begin({ item, session: 1 });
			record.claims.finish({ item, session: 1 });
		},
	};
}

// The feed's entries of placings in an epic, newest first, without their time.
function epicPlacingsInFeed(setup: Setup): object[] {
	return setup.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "item-placed-in-epic")
		.map(({ at: _at, ...entry }) => entry);
}

function epicPlacingOf(event: RecordedEvent): object[] {
	return event.kind === "item-placed-in-epic" ? [event.details] : [];
}

test("a new work item is in no epic", () => {
	const setup = recordWithEpicsAndWorkItems();

	assert.equal(setup.workItems.get("AP-1").epic, undefined);
	assert.equal("epic" in setup.workItems.get("AP-1"), false);
	assert.deepEqual(setup.getEpicPlacings(), []);
});

test("a work item created in an epic is in it, by a placing recorded with its creation", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	const id = setup.workItems.create(
		{
			project: "AP",
			kind: "feature",
			title: "A feature",
			description: "",
			epic: 2,
		},
		sessionOne,
	);

	assert.equal(setup.workItems.get(id).epic, 2);
	assert.equal(setup.workItems.get(id).slice, undefined);
	assert.deepEqual(setup.getEpicPlacings(), [{ item: "AP-5", epic: 2 }]);
	const added = setup.log.getEvents("AP").slice(before);
	assert.deepEqual(
		added.map((event) => [event.kind, event.actor]),
		[
			["item-created", sessionOne],
			["item-placed-in-epic", sessionOne],
		],
	);
	assert.deepEqual(added[0]?.details, {
		item: "AP-5",
		kind: "feature",
		title: "A feature",
		description: "",
	});
});

test("a work item created in a slice and an epic records its creation, its slice and its epic, in that order", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	const id = setup.workItems.create({ ...aTask, slice: 3, epic: 2 }, api);

	assert.equal(setup.workItems.get(id).slice, 3);
	assert.equal(setup.workItems.get(id).epic, 2);
	assert.deepEqual(setup.getKindsSince(before), [
		"item-created",
		"item-placed",
		"item-placed-in-epic",
	]);
});

test("a work item is not created in an epic the project does not have", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.create({ ...aTask, epic: 4 }, api),
		UnknownEpicError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.equal(setup.getEventCount(), before);
});

test("a work item is not created in a slice the project has and an epic it does not have, and is placed in neither", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.create({ ...aTask, slice: 2, epic: 4 }, api),
		UnknownEpicError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.equal(setup.getEventCount(), before);
});

test("at a creation in a slice and an epic the project has neither of, the slice is refused first, and nothing is recorded", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.create({ ...aTask, slice: 4, epic: 4 }, api),
		UnknownSliceError,
	);
	assert.equal(setup.getEventCount(), before);
});

test("a work item is neither created, placed nor claimed in a slice the project has and an epic it does not have", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.claims.beginOnNewItem({ ...aTask, slice: 2, epic: 4 }, 1),
		UnknownEpicError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.deepEqual(setup.claims.getHeld("AP"), []);
	assert.deepEqual(
		setup.sliceStandings.getOf({ project: "AP", slice: 2 }).workItems,
		[],
	);
	assert.equal(setup.getEventCount(), before);
});

test("a session that has ended is refused before an epic the project does not have, and nothing is recorded", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "Done.",
		left: "Left.",
		learned: "Learned.",
		itemsDone: [],
		itemsLeft: [],
	});
	const before = setup.getEventCount();

	assert.throws(
		() => setup.claims.beginOnNewItem({ ...aTask, epic: 4 }, 1),
		SessionEndedError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.equal(setup.getEventCount(), before);
});

test("a work item created and claimed in an epic records its creation, its placing and its claim, in that order", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	const id = setup.claims.beginOnNewItem({ ...aTask, epic: 2 }, 1);

	assert.equal(setup.workItems.get(id).epic, 2);
	assert.deepEqual(
		setup.log
			.getEvents("AP")
			.slice(before)
			.map((event) => [event.kind, event.actor]),
		[
			["item-created", sessionOne],
			["item-placed-in-epic", sessionOne],
			["item-claimed", sessionOne],
		],
	);
});

test("a work item created and claimed in a slice and an epic records the claim last", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	setup.claims.beginOnNewItem({ ...aTask, slice: 3, epic: 2 }, 1);

	assert.deepEqual(setup.getKindsSince(before), [
		"item-created",
		"item-placed",
		"item-placed-in-epic",
		"item-claimed",
	]);
});

test("a work item is neither created nor claimed in an epic the project does not have", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.claims.beginOnNewItem({ ...aTask, epic: 4 }, 1),
		UnknownEpicError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.deepEqual(setup.claims.getHeld("AP"), []);
	assert.equal(setup.getEventCount(), before);
});

test("a work item that a session holds can be placed in an epic, and stays held", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.claims.begin({ item: "AP-1", session: 1 });
	const held = setup.claims.getHeld("AP");

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	assert.equal(setup.workItems.get("AP-1").epic, 2);
	assert.equal(setup.workItems.get("AP-1").status, "started");
	assert.deepEqual(setup.claims.getHeld("AP"), held);
});

test("the feed has a placing in an epic with its work item, the epic placed in and who did it", () => {
	const setup = recordWithEpicsAndWorkItems();

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, sessionOne);

	assert.deepEqual(epicPlacingsInFeed(setup), [
		{
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "A task",
			itemEpic: { number: 2, title: "A purpose" },
			epic: 2,
			epicTitle: "A purpose",
			session: 1,
		},
	]);
});

test("the feed has a move with the epic left, and a taking out without an epic placed in", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.placeInEpic({ item: "AP-1", epic: 3 }, api);
	setup.workItems.takeOutOfEpic("AP-1", api);

	assert.deepEqual(epicPlacingsInFeed(setup), [
		{
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "A task",
			from: 3,
			fromTitle: "A purpose",
		},
		{
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "A task",
			epic: 3,
			epicTitle: "A purpose",
			from: 2,
			fromTitle: "A purpose",
		},
		{
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "A task",
			epic: 2,
			epicTitle: "A purpose",
		},
	]);
});

test("the feed's entries of a placing in a slice and of one in an epic keep the number placed in, and say where the work item is now", () => {
	const setup = recordWithEpicsAndWorkItems();

	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	const placings = setup.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what.startsWith("item-placed"))
		.map(({ at: _at, ...entry }) => entry);
	const now = {
		item: "AP-1",
		itemTitle: "A task",
		itemSlice: { number: 3, title: "You see a thing" },
		itemEpic: { number: 2, title: "A purpose" },
	};
	assert.deepEqual(placings.toSorted(byWhat), [
		{ what: "item-placed", ...now, slice: 3, sliceTitle: "You see a thing" },
		{
			what: "item-placed-in-epic",
			...now,
			epic: 2,
			epicTitle: "A purpose",
		},
	]);
});

test("the feed has three entries for a work item created in a slice and an epic", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.activityFeed.getOf("AP").length;

	setup.workItems.create({ ...aTask, slice: 3, epic: 2 }, api);

	const feed = setup.activityFeed.getOf("AP");
	const added = feed.slice(0, feed.length - before).map((entry) => entry.what);
	assert.deepEqual(added.toSorted(), [
		"item-created",
		"item-placed",
		"item-placed-in-epic",
	]);
});

test("placing a work item in an epic records the work item, the epic and who did it", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, sessionOne);

	assert.equal(setup.workItems.get("AP-1").epic, 2);
	const added = setup.log.getEvents("AP").slice(before);
	assert.equal(added.length, 1);
	assert.equal(added[0]?.kind, "item-placed-in-epic");
	assert.deepEqual(added[0]?.actor, sessionOne);
	assert.deepEqual(added[0]?.details, { item: "AP-1", epic: 2 });
});

test("moving a work item to another epic records the epic it was in", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.placeInEpic({ item: "AP-1", epic: 3 }, api);

	assert.equal(setup.workItems.get("AP-1").epic, 3);
	assert.deepEqual(setup.getEpicPlacings().at(-1), {
		item: "AP-1",
		epic: 3,
		from: 2,
	});
});

test("taking a work item out of its epic records the epic it was in, and no epic it goes to", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.takeOutOfEpic("AP-1", sessionOne);

	assert.equal(setup.workItems.get("AP-1").epic, undefined);
	assert.equal("epic" in setup.workItems.get("AP-1"), false);
	assert.deepEqual(setup.getEpicPlacings().at(-1), { item: "AP-1", from: 2 });
});

test("placing a work item in the epic it is in records nothing", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	const before = setup.getEventCount();

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	assert.equal(setup.getEventCount(), before);
});

test("taking out a work item that is in no epic records nothing", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	setup.workItems.takeOutOfEpic("AP-1", api);

	assert.equal(setup.getEventCount(), before);
});

test("taking out of its epic a work item that is in a slice and in no epic records nothing, and leaves it in its slice", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	const before = setup.getEventCount();

	setup.workItems.takeOutOfEpic("AP-1", api);

	assert.equal(setup.getEventCount(), before);
	assert.equal(setup.workItems.get("AP-1").slice, 2);
});

test("a work item is not placed in an epic its project does not have, and nothing is recorded", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.placeInEpic({ item: "AP-1", epic: 4 }, api),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.workItems.placeInEpic({ item: "XY-1", epic: 2 }, api),
		UnknownEpicError,
	);
	assert.equal(setup.workItems.get("AP-1").epic, 2);
	assert.equal(setup.workItems.get("XY-1").epic, undefined);
	assert.equal(setup.getEventCount(), before);
});

test("a work item that does not exist cannot be placed in an epic or taken out of one, and nothing is recorded", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.placeInEpic({ item: "AP-9", epic: 2 }, api),
		UnknownWorkItemError,
	);
	assert.throws(
		() => setup.workItems.takeOutOfEpic("AP-9", api),
		UnknownWorkItemError,
	);
	assert.equal(setup.getEventCount(), before);
});

test("a work item that does not exist is refused before an epic the project does not have, and nothing is recorded", () => {
	const setup = recordWithEpicsAndWorkItems();
	const before = setup.getEventCount();

	assert.throws(
		() => setup.workItems.placeInEpic({ item: "AP-9", epic: 4 }, api),
		UnknownWorkItemError,
	);
	assert.equal(setup.getEventCount(), before);
});

test("placing in an epic changes only the epic of the work item it names", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.finish("AP-1");
	const before = setup.workItems.get("AP-1");

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	assert.deepEqual(setup.workItems.get("AP-1"), { ...before, epic: 2 });
	assert.equal(setup.workItems.get("AP-2").epic, undefined);
});

test("a work item is in a slice and an epic at once, and each placing leaves the other", () => {
	const setup = recordWithEpicsAndWorkItems();

	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.place({ item: "AP-1", slice: 1 }, api);

	assert.equal(setup.workItems.get("AP-1").slice, 1);
	assert.equal(setup.workItems.get("AP-1").epic, 2);
});

test("taking a work item out of its slice leaves it in its epic, and out of its epic leaves it in its slice", () => {
	const setup = recordWithEpicsAndWorkItems();
	for (const item of ["AP-1", "AP-2"]) {
		setup.workItems.place({ item, slice: 3 }, api);
		setup.workItems.placeInEpic({ item, epic: 2 }, api);
	}

	setup.workItems.takeOutOfSlice("AP-1", api);
	setup.workItems.takeOutOfEpic("AP-2", api);

	assert.equal(setup.workItems.get("AP-1").slice, undefined);
	assert.equal(setup.workItems.get("AP-1").epic, 2);
	assert.equal(setup.workItems.get("AP-2").slice, 3);
	assert.equal(setup.workItems.get("AP-2").epic, undefined);
});

test("a move to another epic names the epic left, not the slice the work item is in", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	assert.deepEqual(setup.getEpicPlacings().at(-1), {
		item: "AP-1",
		epic: 2,
		from: 1,
	});
});

test("a move to another slice names the slice left, not the epic the work item is in", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 3 }, api);
	setup.workItems.place({ item: "AP-1", slice: 1 }, api);

	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	const slicePlacings = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "item-placed");
	assert.deepEqual(slicePlacings.at(-1)?.details, {
		item: "AP-1",
		slice: 2,
		from: 1,
	});
});

test("an edit of a work item's title leaves it in its epic", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.edit({ item: "AP-1", title: "Another title" }, api);

	assert.equal(setup.workItems.get("AP-1").epic, 2);
});

test("an epic with no work items is open, with nothing counted", () => {
	const setup = recordWithEpicsAndWorkItems();

	assert.deepEqual(setup.epicStandings.getOf(epicTwo), {
		state: "open",
		counts: { open: 0, started: 0, done: 0 },
		workItems: [],
	});
});

test("an epic none of whose work items was started is open", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);

	const standing = setup.epicStandings.getOf(epicTwo);

	assert.equal(standing.state, "open");
	assert.deepEqual(standing.counts, { open: 2, started: 0, done: 0 });
});

test("an epic with a work item that is started is under way", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);
	setup.claims.begin({ item: "AP-2", session: 1 });

	const standing = setup.epicStandings.getOf(epicTwo);

	assert.equal(standing.state, "under-way");
	assert.deepEqual(standing.counts, { open: 1, started: 1, done: 0 });
});

test("an epic whose one work item is started is under way", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.claims.begin({ item: "AP-1", session: 1 });

	assert.equal(setup.epicStandings.getOf(epicTwo).state, "under-way");
});

test("an epic with a work item done and another not done is under way", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);
	setup.finish("AP-1");

	const standing = setup.epicStandings.getOf(epicTwo);

	assert.equal(standing.state, "under-way");
	assert.deepEqual(standing.counts, { open: 1, started: 0, done: 1 });
});

test("an epic all of whose work items are done is all done", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);
	setup.finish("AP-1");
	setup.finish("AP-2");

	const standing = setup.epicStandings.getOf(epicTwo);

	assert.equal(standing.state, "all-done");
	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 2 });
});

test("a done work item placed in an epic counts as done there", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.finish("AP-1");

	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	assert.equal(setup.epicStandings.getOf(epicTwo).state, "all-done");
});

test("an epic that is all done and gets an open work item is under way again", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.finish("AP-1");

	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);

	assert.equal(setup.epicStandings.getOf(epicTwo).state, "under-way");
});

test("an epic that is all done and loses its last work item is open again", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.finish("AP-1");

	setup.workItems.takeOutOfEpic("AP-1", api);

	assert.equal(setup.epicStandings.getOf(epicTwo).state, "open");
});

test("a work item that was moved counts in the epic it is in now, and not in the one it left", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.placeInEpic({ item: "AP-1", epic: 3 }, api);

	assert.deepEqual(setup.epicStandings.getOf(epicTwo).workItems, []);
	assert.deepEqual(
		setup.epicStandings
			.getOf({ project: "AP", epic: 3 })
			.workItems.map((workItem) => workItem.id),
		["AP-1"],
	);
});

test("a work item that was taken out counts in no epic", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	setup.workItems.takeOutOfEpic("AP-1", api);

	assert.deepEqual(setup.epicStandings.getOf(epicTwo).counts, {
		open: 0,
		started: 0,
		done: 0,
	});
});

test("an epic's work items are whole work items, in the order of their numbers", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-3", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.place({ item: "AP-1", slice: 3 }, api);

	const { workItems } = setup.epicStandings.getOf(epicTwo);

	assert.deepEqual(workItems, [
		setup.workItems.get("AP-1"),
		setup.workItems.get("AP-3"),
	]);
	assert.equal(workItems[0]?.slice, 3);
	assert.equal(workItems[0]?.epic, 2);
});

test("an epic counts only the work items of its own project", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "XY-1", epic: 1 }, api);

	assert.deepEqual(
		setup.epicStandings.getOf({ project: "AP", epic: 1 }).workItems,
		[],
	);
	assert.deepEqual(
		setup.epicStandings
			.getOf({ project: "XY", epic: 1 })
			.workItems.map(({ id }) => id),
		["XY-1"],
	);
});

test("an epic does not count the work items of the slice of the same number, nor a slice those of the epic", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);

	assert.deepEqual(
		setup.epicStandings.getOf(epicTwo).workItems.map(({ id }) => id),
		["AP-2"],
	);
	assert.deepEqual(
		setup.sliceStandings
			.getOf({ project: "AP", slice: 2 })
			.workItems.map(({ id }) => id),
		["AP-1"],
	);
});

test("the standing of an epic that does not exist cannot be read", () => {
	const setup = recordWithEpicsAndWorkItems();

	assert.throws(
		() => setup.epicStandings.getOf({ project: "AP", epic: 4 }),
		UnknownEpicError,
	);
	assert.throws(
		() => setup.epicStandings.getOf({ project: "NO", epic: 1 }),
		UnknownProjectError,
	);
});

test("an epic's history has the placings that name it, as the epic placed in or the epic left", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-3", epic: 2 }, api);
	setup.workItems.takeOutOfEpic("AP-3", api);

	const history = setup.epics.getHistory(epicTwo);

	assert.deepEqual(
		history.map((event) => [event.kind, event.details]),
		[
			["epic-created", { epic: 2, title: "A purpose", description: "" }],
			["item-placed-in-epic", { item: "AP-1", epic: 2 }],
			["item-placed-in-epic", { item: "AP-1", epic: 3, from: 2 }],
			["item-placed-in-epic", { item: "AP-3", epic: 2 }],
			["item-placed-in-epic", { item: "AP-3", from: 2 }],
		],
	);
});

test("an epic's history has no placing in the slice of the same number, nor a slice's a placing in the epic", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);
	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 3 }, api);

	assert.deepEqual(
		setup.epics.getHistory(epicTwo).map((event) => event.kind),
		["epic-created", "item-placed-in-epic", "item-placed-in-epic"],
	);
	assert.deepEqual(
		setup.slices
			.getHistory({ project: "AP", slice: 2 })
			.map((event) => event.kind),
		["slice-created", "item-placed", "item-placed"],
	);
});

test("a work item's history has its placings in epics, among its other events in the order they happened", () => {
	const setup = recordWithEpicsAndWorkItems();
	setup.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 2 }, api);
	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.takeOutOfEpic("AP-1", api);

	const kinds = setup.workItems.getHistory("AP-1").map((event) => event.kind);

	assert.deepEqual(kinds, [
		"item-created",
		"item-placed-in-epic",
		"item-placed",
		"item-placed-in-epic",
	]);
});

function byWhat(one: { what: string }, other: { what: string }): number {
	return one.what.localeCompare(other.what);
}
