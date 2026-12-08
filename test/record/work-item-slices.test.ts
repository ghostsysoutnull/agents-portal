import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownSliceError } from "../../src/record/unknown-slice-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };
const sliceTwo = { project: "AP", slice: 2 };

type Setup = PortalRecord & {
	// The details of every item-placed event of the project AP, oldest first.
	readonly getPlacings: () => readonly object[];
	// Session 1 claims the work item and finishes it.
	readonly finish: (item: string) => void;
};

// The project AP has the slices 1 to 3, the tasks AP-1 to AP-4 in no slice,
// and the session 1. The project XY has the slice 1 and the task XY-1.
function recordWithSlicesAndWorkItems(): Setup {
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
	for (const project of ["AP", "AP", "AP", "AP", "XY"]) {
		record.workItems.create(
			{ project, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		getPlacings: () => record.log.getEvents("AP").flatMap(placingOf),
		finish: (item) => {
			record.claims.begin({ item, session: 1 });
			record.claims.finish({ item, session: 1 });
		},
	};
}

// The feed's entries of placings, newest first, without their time.
function placingsInFeed(setup: Setup): object[] {
	return setup.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "item-placed")
		.map(({ at: _at, ...entry }) => entry);
}

function placingOf(event: RecordedEvent): object[] {
	return event.kind === "item-placed" ? [event.details] : [];
}

test("a new work item is in no slice", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.equal(setup.workItems.get("AP-1").slice, undefined);
	assert.deepEqual(setup.getPlacings(), []);
});

test("a work item created in a slice is in it, by a placing recorded with its creation", () => {
	const setup = recordWithSlicesAndWorkItems();

	const id = setup.workItems.create(
		{
			project: "AP",
			kind: "feature",
			title: "A feature",
			description: "",
			slice: 2,
		},
		sessionOne,
	);

	assert.equal(setup.workItems.get(id).slice, 2);
	assert.deepEqual(setup.getPlacings(), [{ item: "AP-5", slice: 2 }]);
	const created = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "item-created")
		.at(-1);
	assert.deepEqual(created?.details, {
		item: "AP-5",
		kind: "feature",
		title: "A feature",
		description: "",
	});
});

test("a work item is not created in a slice the project does not have", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.throws(
		() =>
			setup.workItems.create(
				{
					project: "AP",
					kind: "task",
					title: "A task",
					description: "",
					slice: 4,
				},
				api,
			),
		UnknownSliceError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
});

test("a work item created and claimed in a slice records its creation, its placing and its claim, in that order", () => {
	const setup = recordWithSlicesAndWorkItems();
	const before = setup.log.getEvents("AP").length;

	const id = setup.claims.beginOnNewItem(
		{
			project: "AP",
			kind: "task",
			title: "A task",
			description: "",
			slice: 2,
		},
		1,
	);

	assert.equal(setup.workItems.get(id).slice, 2);
	assert.deepEqual(
		setup.log
			.getEvents("AP")
			.slice(before)
			.map((event) => [event.kind, event.actor]),
		[
			["item-created", sessionOne],
			["item-placed", sessionOne],
			["item-claimed", sessionOne],
		],
	);
});

test("a work item is neither created nor claimed in a slice the project does not have", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.throws(
		() =>
			setup.claims.beginOnNewItem(
				{
					project: "AP",
					kind: "task",
					title: "A task",
					description: "",
					slice: 4,
				},
				1,
			),
		UnknownSliceError,
	);
	assert.equal(setup.workItems.getAll("AP").length, 4);
	assert.deepEqual(setup.claims.getHeld("AP"), []);
});

test("a work item that a session holds can be placed, and stays held", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.claims.begin({ item: "AP-1", session: 1 });
	const held = setup.claims.getHeld("AP");

	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	assert.equal(setup.workItems.get("AP-1").slice, 2);
	assert.equal(setup.workItems.get("AP-1").status, "started");
	assert.deepEqual(setup.claims.getHeld("AP"), held);
});

test("the feed has a placing with its work item, the slice placed in and who did it", () => {
	const setup = recordWithSlicesAndWorkItems();

	setup.workItems.place({ item: "AP-1", slice: 2 }, sessionOne);

	assert.deepEqual(placingsInFeed(setup), [
		{
			what: "item-placed",
			item: "AP-1",
			itemTitle: "A task",
			itemSlice: { number: 2, title: "You see a thing" },
			slice: 2,
			sliceTitle: "You see a thing",
			session: 1,
		},
	]);
});

test("the feed has a move with the slice left, and a taking out without a slice placed in", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.takeOutOfSlice("AP-1", api);

	assert.deepEqual(placingsInFeed(setup), [
		{
			what: "item-placed",
			item: "AP-1",
			itemTitle: "A task",
			from: 3,
			fromTitle: "You see a thing",
		},
		{
			what: "item-placed",
			item: "AP-1",
			itemTitle: "A task",
			slice: 3,
			sliceTitle: "You see a thing",
			from: 2,
			fromTitle: "You see a thing",
		},
		{
			what: "item-placed",
			item: "AP-1",
			itemTitle: "A task",
			slice: 2,
			sliceTitle: "You see a thing",
		},
	]);
});

test("the feed has two entries for a work item created in a slice: its creation and its placing", () => {
	const setup = recordWithSlicesAndWorkItems();
	const before = setup.activityFeed.getOf("AP").length;

	setup.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "", slice: 2 },
		api,
	);

	const feed = setup.activityFeed.getOf("AP");
	const added = feed.slice(0, feed.length - before).map((entry) => entry.what);
	assert.deepEqual(added.toSorted(), ["item-created", "item-placed"]);
});

test("placing a work item records the work item, the slice and who did it", () => {
	const setup = recordWithSlicesAndWorkItems();

	setup.workItems.place({ item: "AP-1", slice: 2 }, sessionOne);

	assert.equal(setup.workItems.get("AP-1").slice, 2);
	const placed = setup.log
		.getEvents("AP")
		.filter((event) => event.kind === "item-placed");
	assert.equal(placed.length, 1);
	assert.deepEqual(placed[0]?.actor, sessionOne);
	assert.deepEqual(placed[0]?.details, { item: "AP-1", slice: 2 });
});

test("moving a work item records the slice it was in", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.place({ item: "AP-1", slice: 3 }, api);

	assert.equal(setup.workItems.get("AP-1").slice, 3);
	assert.deepEqual(setup.getPlacings().at(-1), {
		item: "AP-1",
		slice: 3,
		from: 2,
	});
});

test("taking a work item out records the slice it was in, and no slice it goes to", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.takeOutOfSlice("AP-1", sessionOne);

	assert.equal(setup.workItems.get("AP-1").slice, undefined);
	assert.deepEqual(setup.getPlacings().at(-1), { item: "AP-1", from: 2 });
});

test("placing a work item in the slice it is in records nothing", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	assert.equal(setup.getPlacings().length, 1);
});

test("taking out a work item that is in no slice records nothing", () => {
	const setup = recordWithSlicesAndWorkItems();

	setup.workItems.takeOutOfSlice("AP-1", api);

	assert.deepEqual(setup.getPlacings(), []);
});

test("a work item is not placed in a slice its project does not have, and nothing is recorded", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	assert.throws(
		() => setup.workItems.place({ item: "AP-1", slice: 4 }, api),
		UnknownSliceError,
	);
	assert.throws(
		() => setup.workItems.place({ item: "XY-1", slice: 2 }, api),
		UnknownSliceError,
	);
	assert.equal(setup.workItems.get("AP-1").slice, 2);
	assert.equal(setup.getPlacings().length, 1);
});

test("a work item that does not exist cannot be placed or taken out", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.throws(
		() => setup.workItems.place({ item: "AP-9", slice: 2 }, api),
		UnknownWorkItemError,
	);
	assert.throws(
		() => setup.workItems.takeOutOfSlice("AP-9", api),
		UnknownWorkItemError,
	);
});

test("placing changes only the slice of the work item it names", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.finish("AP-1");
	const before = setup.workItems.get("AP-1");

	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	assert.deepEqual(setup.workItems.get("AP-1"), { ...before, slice: 2 });
	assert.equal(setup.workItems.get("AP-2").slice, undefined);
});

test("an edit of a work item's title leaves it in its slice", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.edit({ item: "AP-1", title: "Another title" }, api);

	assert.equal(setup.workItems.get("AP-1").slice, 2);
});

test("a slice with no work items is open, with nothing counted", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.deepEqual(setup.sliceStandings.getOf(sliceTwo), {
		state: "open",
		counts: { open: 0, started: 0, done: 0 },
		workItems: [],
	});
});

test("a slice none of whose work items was started is open", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);

	const standing = setup.sliceStandings.getOf(sliceTwo);

	assert.equal(standing.state, "open");
	assert.deepEqual(standing.counts, { open: 2, started: 0, done: 0 });
});

test("a slice with a work item that is started is under way", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);
	setup.claims.begin({ item: "AP-2", session: 1 });

	const standing = setup.sliceStandings.getOf(sliceTwo);

	assert.equal(standing.state, "under-way");
	assert.deepEqual(standing.counts, { open: 1, started: 1, done: 0 });
});

test("a slice with a work item done and another not done is under way", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);
	setup.finish("AP-1");

	const standing = setup.sliceStandings.getOf(sliceTwo);

	assert.equal(standing.state, "under-way");
	assert.deepEqual(standing.counts, { open: 1, started: 0, done: 1 });
});

test("a slice all of whose work items are done is to be checked", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);
	setup.finish("AP-1");
	setup.finish("AP-2");

	const standing = setup.sliceStandings.getOf(sliceTwo);

	assert.equal(standing.state, "to-be-checked");
	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 2 });
});

test("a done work item placed in a slice counts as done there", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.finish("AP-1");

	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	assert.equal(setup.sliceStandings.getOf(sliceTwo).state, "to-be-checked");
});

test("a slice to be checked that gets an open work item is under way again", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.finish("AP-1");

	setup.workItems.place({ item: "AP-2", slice: 2 }, api);

	assert.equal(setup.sliceStandings.getOf(sliceTwo).state, "under-way");
});

test("a work item that was moved counts in the slice it is in now, and not in the one it left", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.place({ item: "AP-1", slice: 3 }, api);

	assert.deepEqual(setup.sliceStandings.getOf(sliceTwo).workItems, []);
	assert.deepEqual(
		setup.sliceStandings
			.getOf({ project: "AP", slice: 3 })
			.workItems.map((workItem) => workItem.id),
		["AP-1"],
	);
});

test("a work item that was taken out counts in no slice", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	setup.workItems.takeOutOfSlice("AP-1", api);

	assert.deepEqual(setup.sliceStandings.getOf(sliceTwo).counts, {
		open: 0,
		started: 0,
		done: 0,
	});
});

test("a slice's work items are whole work items, in the order of their numbers", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);

	const { workItems } = setup.sliceStandings.getOf(sliceTwo);

	assert.deepEqual(workItems, [
		setup.workItems.get("AP-1"),
		setup.workItems.get("AP-3"),
	]);
});

test("a slice counts only the work items of its own project", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "XY-1", slice: 1 }, api);

	assert.deepEqual(
		setup.sliceStandings.getOf({ project: "AP", slice: 1 }).workItems,
		[],
	);
});

test("the standing of a slice that does not exist cannot be read", () => {
	const setup = recordWithSlicesAndWorkItems();

	assert.throws(
		() => setup.sliceStandings.getOf({ project: "AP", slice: 4 }),
		UnknownSliceError,
	);
});

test("a slice's history has the placings that name it, as the slice placed in or the slice left", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 3 }, api);
	setup.workItems.place({ item: "AP-1", slice: 3 }, api);
	setup.workItems.place({ item: "AP-3", slice: 2 }, api);
	setup.workItems.takeOutOfSlice("AP-3", api);

	const history = setup.slices.getHistory(sliceTwo);

	assert.deepEqual(
		history.map((event) => [event.kind, event.details]),
		[
			[
				"slice-created",
				{ slice: 2, title: "You see a thing", description: "" },
			],
			["item-placed", { item: "AP-1", slice: 2 }],
			["item-placed", { item: "AP-1", slice: 3, from: 2 }],
			["item-placed", { item: "AP-3", slice: 2 }],
			["item-placed", { item: "AP-3", from: 2 }],
		],
	);
});

test("a work item's history has its placings", () => {
	const setup = recordWithSlicesAndWorkItems();
	setup.workItems.place({ item: "AP-1", slice: 2 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);

	const kinds = setup.workItems.getHistory("AP-1").map((event) => event.kind);

	assert.deepEqual(kinds, ["item-created", "item-placed"]);
});
