import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";

// Where the work item of a feed's entry is now: the slice and the epic it is
// in, each with its number and its title.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FIRST = "11111111-1111-4111-8111-111111111111";

const SEEN = { number: 1, title: "You see it" };
const CHANGED = { number: 2, title: "You change it" };
const QUALITY = { number: 1, title: "Quality" };
const SPEED = { number: 2, title: "Speed" };

function task(title = "A task", project = "AP") {
	return { project, kind: "task", title, description: "" } as const;
}

function newGroup(title: string, project = "AP") {
	return { project, title, description: "What it is for." } as const;
}

// The project AP with the task AP-1, the slices 1 and 2, the epics 1 and 2,
// all made by an API caller, and the session 1.
function recordWithGroups(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(task(), api);
	record.slices.create(newGroup(SEEN.title), api);
	record.slices.create(newGroup(CHANGED.title), api);
	record.epics.create(newGroup(QUALITY.title), api);
	record.epics.create(newGroup(SPEED.title), api);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	return record;
}

// The two keys of an entry as it has them: a key it lacks is not in the answer.
function placeOf(entry: FeedEntry): object {
	return Object.fromEntries(
		Object.entries(entry).filter(
			([key]) => key === "itemSlice" || key === "itemEpic",
		),
	);
}

// The places in the entries of one work item, newest first.
function placesOf(record: PortalRecord, item: string, project = "AP") {
	return record.activityFeed
		.getOf(project)
		.filter((entry) => entry.item === item)
		.map(placeOf);
}

// As many of one place as a list of places has entries.
function everyOne(places: readonly object[], place: object): object[] {
	return places.map(() => place);
}

test("an entry of a work item in a slice has the slice's number and title, and no epic", () => {
	const record = recordWithGroups();

	record.workItems.place({ item: "AP-1", slice: 1 }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 2);
	assert.deepEqual(places, everyOne(places, { itemSlice: SEEN }));
});

test("an entry of a work item in an epic has the epic's number and title, and no slice", () => {
	const record = recordWithGroups();

	record.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 2);
	assert.deepEqual(places, everyOne(places, { itemEpic: SPEED }));
});

test("an entry of a work item in slice 1 and epic 1 has both, each with its own title", () => {
	const record = recordWithGroups();

	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 3);
	assert.deepEqual(
		places,
		everyOne(places, { itemSlice: SEEN, itemEpic: QUALITY }),
	);
});

test("an entry of a work item in no slice and no epic has neither key", () => {
	const record = recordWithGroups();

	record.claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(placesOf(record, "AP-1"), [{}, {}]);
});

test("a claim made before the placing has the place too", () => {
	const record = recordWithGroups();
	record.claims.begin({ item: "AP-1", session: 1 });

	record.workItems.place({ item: "AP-1", slice: 2 }, api);

	const claim = record.activityFeed
		.getOf("AP")
		.find((entry) => entry.what === "item-claimed");
	assert.ok(claim);
	assert.deepEqual(placeOf(claim), { itemSlice: CHANGED });
});

test("after a move to another slice, every entry of the work item has the slice moved to", () => {
	const record = recordWithGroups();
	record.workItems.place({ item: "AP-1", slice: 1 }, api);

	record.workItems.place({ item: "AP-1", slice: 2 }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 3);
	assert.deepEqual(places, everyOne(places, { itemSlice: CHANGED }));
});

test("after a move to another epic, every entry of the work item has the epic moved to", () => {
	const record = recordWithGroups();
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	record.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 3);
	assert.deepEqual(places, everyOne(places, { itemEpic: SPEED }));
});

test("a work item taken out of its slice has no slice in any entry, and keeps its epic", () => {
	const record = recordWithGroups();
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	record.workItems.takeOutOfSlice("AP-1", api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 4);
	assert.deepEqual(places, everyOne(places, { itemEpic: QUALITY }));
});

test("a work item taken out of its epic has no epic in any entry, and keeps its slice", () => {
	const record = recordWithGroups();
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	record.workItems.takeOutOfEpic("AP-1", api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 4);
	assert.deepEqual(places, everyOne(places, { itemSlice: SEEN }));
});

test("an edit of the slice's title shows in every entry of its work items", () => {
	const record = recordWithGroups();
	record.workItems.place({ item: "AP-1", slice: 1 }, api);

	record.slices.edit({ project: "AP", slice: 1, title: "You read it" }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 2);
	assert.deepEqual(
		places,
		everyOne(places, { itemSlice: { number: 1, title: "You read it" } }),
	);
});

test("an edit of the epic's title shows in every entry of its work items", () => {
	const record = recordWithGroups();
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	record.epics.edit({ project: "AP", epic: 1, title: "Fewer faults" }, api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 2);
	assert.deepEqual(
		places,
		everyOne(places, { itemEpic: { number: 1, title: "Fewer faults" } }),
	);
});

// AP-1, a task that is edited, noted, found at fault three times, claimed and
// finished. AP-2, a defect that is filed, claimed and finished with its cause.
// AP-3, a task that is archived and brought back. Each is in slice 1 and epic 1.
function recordWithEveryKind(): PortalRecord {
	const record = recordWithGroups();
	const fault = {
		item: "AP-1",
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	};
	record.workItems.edit({ item: "AP-1", title: "A task, renamed" }, api);
	record.notes.add({ item: "AP-1", text: "A remark." }, sessionOne);
	record.findings.record(fault, sessionOne);
	record.findings.record(fault, sessionOne);
	record.findings.record(
		{ item: "AP-1", foundBy: "reviewer", text: "Not real.", rejected: true },
		sessionOne,
	);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);
	record.findings.withdraw({ item: "AP-1", number: 2 }, sessionOne);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.claims.finish({ item: "AP-1", session: 1 });
	const defect = record.claims.beginOnNewItem(
		{ ...task("A fault"), kind: "defect" },
		1,
	);
	record.claims.finish({ item: defect, session: 1, cause: "AP-1" });
	const archived = record.workItems.create(task("Not wanted"), api);
	record.archive.archiveWorkItem(archived, api);
	record.archive.restoreWorkItem(archived, api);
	for (const item of ["AP-1", defect, archived]) {
		record.workItems.place({ item, slice: 1 }, api);
		record.workItems.placeInEpic({ item, epic: 1 }, api);
	}
	return record;
}

const KINDS_WITH_ITEM = [
	"cause-recorded",
	"defect-filed",
	"finding-recorded",
	"finding-rejected",
	"finding-withdrawn",
	"item-archived",
	"item-claimed",
	"item-created",
	"item-edited",
	"item-finished",
	"item-placed",
	"item-placed-in-epic",
	"item-restored",
	"note-added",
];

test("each kind of entry with a work item has the slice and the epic", () => {
	const record = recordWithEveryKind();

	const withItem = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.item !== undefined);

	const kinds = [...new Set(withItem.map((entry) => entry.what))].sort();
	assert.deepEqual(kinds, KINDS_WITH_ITEM);
	assert.deepEqual(
		withItem.map(placeOf),
		everyOne(withItem, { itemSlice: SEEN, itemEpic: QUALITY }),
	);
});

test("an entry with no work item has neither key, in a project whose work items have both", () => {
	const record = recordWithEveryKind();
	const later = record.workItems.create(task("A later task"), api);
	record.workItems.setOrder({ project: "AP", items: [later] }, api);
	record.slices.edit({ project: "AP", slice: 1, title: "You read it" }, api);
	record.epics.edit({ project: "AP", epic: 1, title: "Fewer faults" }, api);
	record.slices.setOrder({ project: "AP", slices: [2, 1] }, api);
	record.handoffs.record({
		project: "AP",
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});

	const withoutItem = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.item === undefined);

	const kinds = [...new Set(withoutItem.map((entry) => entry.what))].sort();
	assert.deepEqual(kinds, [
		"epic-created",
		"epic-edited",
		"order-set",
		"session-handed-off",
		"session-took-lead",
		"slice-created",
		"slice-edited",
		"slices-ordered",
	]);
	assert.deepEqual(withoutItem.map(placeOf), everyOne(withoutItem, {}));
});

test("the entry of a cause has the slice and the epic of the defect, not of its cause", () => {
	const record = recordWithGroups();
	const defect = record.claims.beginOnNewItem(
		{ ...task("A fault"), kind: "defect" },
		1,
	);
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);
	record.workItems.place({ item: defect, slice: 2 }, api);
	record.workItems.placeInEpic({ item: defect, epic: 2 }, api);

	record.claims.finish({ item: defect, session: 1, cause: "AP-1" });

	const cause = record.activityFeed
		.getOf("AP")
		.find((entry) => entry.what === "cause-recorded");
	assert.ok(cause);
	assert.equal(cause.cause, "AP-1");
	assert.deepEqual(placeOf(cause), { itemSlice: CHANGED, itemEpic: SPEED });
});

test("the entry of a cause whose defect is in no slice and no epic has neither key, wherever its cause is", () => {
	const record = recordWithGroups();
	const defect = record.claims.beginOnNewItem(
		{ ...task("A fault"), kind: "defect" },
		1,
	);
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	record.claims.finish({ item: defect, session: 1, cause: "AP-1" });

	const cause = record.activityFeed
		.getOf("AP")
		.find((entry) => entry.what === "cause-recorded");
	assert.ok(cause);
	assert.deepEqual(placeOf(cause), {});
});

test("an archived work item keeps the slice and the epic in its entries", () => {
	const record = recordWithGroups();
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 2 }, api);

	record.archive.archiveWorkItem("AP-1", api);

	const places = placesOf(record, "AP-1");
	assert.equal(places.length, 4);
	assert.deepEqual(
		places,
		everyOne(places, { itemSlice: SEEN, itemEpic: SPEED }),
	);
});

test("a work item of another project has the title of that project's slice and epic of the same number", () => {
	const record = recordWithGroups();
	record.projects.create({ key: "XY", name: "Another project" }, api);
	const other = record.workItems.create(task("Another task", "XY"), api);
	record.slices.create(newGroup("Another slice", "XY"), api);
	record.epics.create(newGroup("Another epic", "XY"), api);

	record.workItems.place({ item: other, slice: 1 }, api);
	record.workItems.placeInEpic({ item: other, epic: 1 }, api);
	record.workItems.place({ item: "AP-1", slice: 1 }, api);
	record.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);

	const others = placesOf(record, other, "XY");
	assert.equal(others.length, 3);
	assert.deepEqual(
		others,
		everyOne(others, {
			itemSlice: { number: 1, title: "Another slice" },
			itemEpic: { number: 1, title: "Another epic" },
		}),
	);
	const own = placesOf(record, "AP-1");
	assert.equal(own.length, 3);
	assert.deepEqual(own, everyOne(own, { itemSlice: SEEN, itemEpic: QUALITY }));
});

test("reading the feed of a project whose work items have a slice and an epic adds no event", () => {
	const record = recordWithEveryKind();
	const before = record.log.getEvents("AP").length;

	record.activityFeed.getOf("AP");

	assert.equal(record.log.getEvents("AP").length, before);
});
