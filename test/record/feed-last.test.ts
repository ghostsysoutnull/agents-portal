import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { FeedEntry } from "../../src/record/activity-feed.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { commitId, stateCommit } from "./commit-record.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const FAULT = {
	item: "AP-1",
	foundBy: "reviewer",
	countsAgainst: "developer",
	text: "A held claim is not refused.",
};

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// The last entry of each of the work items given, by its id.
	readonly lastOf: (...items: string[]) => ReadonlyMap<string, FeedEntry>;
	// What happened last to one work item, and when.
	readonly lastWhatOf: (item: string) => WhatAndWhen | undefined;
};

type WhatAndWhen = { readonly what: string; readonly at: string };

function task(project: string, title: string) {
	return { project, kind: "task", title, description: "" } as const;
}

// The projects AP, with the tasks AP-1, AP-2 and AP-3, and BP, with the task
// BP-1, all created at noon by an API caller, and the session 1 of each,
// opened at noon.
function recordWithTasks(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "BP", name: "Another project" }, api);
	for (const title of ["The first", "The second", "The third"]) {
		record.workItems.create(task("AP", title), api);
	}
	record.workItems.create(task("BP", "Of another project"), api);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "BP", agent: "Claude Code" });
	const lastOf = (...items: string[]) =>
		record.activityFeed.getLastOf("AP", items);
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		lastOf,
		lastWhatOf: (item) => {
			const last = lastOf(item).get(item);
			return last && { what: last.what, at: last.at.toString() };
		},
	};
}

// The first entry of AP's whole feed that has the work item as its `item`.
// The feed is not cut short while it has 50 entries or fewer.
function firstInFeedOf(record: PortalRecord, item: string): FeedEntry {
	const entry = record.activityFeed
		.getOf("AP")
		.find((candidate) => candidate.item === item);
	assert.ok(entry);
	return entry;
}

test("a work item that was only created has its creation as its last entry", () => {
	const { lastWhatOf } = recordWithTasks();

	assert.deepEqual(lastWhatOf("AP-1"), {
		what: "item-created",
		at: "2026-12-04T12:00:00Z",
	});
});

test("a work item claimed after it was created has the claim as its last entry", () => {
	const { atMinute, claims, lastWhatOf } = recordWithTasks();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(lastWhatOf("AP-1"), {
		what: "item-claimed",
		at: "2026-12-04T12:05:00Z",
	});
});

test("a note added after the claim is the last entry, with its text", () => {
	const { atMinute, claims, notes, lastOf } = recordWithTasks();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(6);
	notes.add({ item: "AP-1", text: "A remark." }, sessionOne);

	const last = lastOf("AP-1").get("AP-1");

	assert.deepEqual(
		[last?.what, last?.text, last?.session],
		["note-added", "A remark.", 1],
	);
});

test("a fault recorded last is the last entry, with who found it", () => {
	const { atMinute, claims, findings, lastOf } = recordWithTasks();
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(6);
	findings.record(FAULT, sessionOne);

	const last = lastOf("AP-1").get("AP-1");

	assert.deepEqual(
		[last?.what, last?.text, last?.foundBy, last?.countsAgainst],
		["finding-recorded", FAULT.text, "reviewer", "developer"],
	);
});

test("the last entry is found when more than 50 entries came after it", () => {
	const { atMinute, claims, notes, lastWhatOf, activityFeed } =
		recordWithTasks();
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });
	for (let minute = 6; minute < 66; minute += 1) {
		atMinute(minute);
		notes.add({ item: "AP-2", text: "A remark." }, api);
	}

	const inFeed = activityFeed.getOf("AP").some(({ item }) => item === "AP-1");

	assert.equal(inFeed, false);
	assert.deepEqual(lastWhatOf("AP-1"), {
		what: "item-claimed",
		at: "2026-12-04T12:05:00Z",
	});
});

test("of two entries of one moment, the last is the one recorded later", () => {
	const { atMinute, notes, lastOf } = recordWithTasks();
	atMinute(5);
	notes.add({ item: "AP-1", text: "The earlier." }, api);
	notes.add({ item: "AP-1", text: "The later." }, api);

	assert.equal(lastOf("AP-1").get("AP-1")?.text, "The later.");
});

test("an entry with an earlier time recorded later is not the last", () => {
	const { atMinute, notes, lastOf } = recordWithTasks();
	atMinute(10);
	notes.add({ item: "AP-1", text: "At minute 10." }, api);
	atMinute(5);
	notes.add({ item: "AP-1", text: "At minute 5." }, api);

	assert.equal(lastOf("AP-1").get("AP-1")?.text, "At minute 10.");
});

test("the last entry of each work item is the first the whole feed has for it", () => {
	const record = recordWithTasks();
	record.atMinute(1);
	record.claims.begin({ item: "AP-1", session: 1 });
	record.findings.record(FAULT, sessionOne);
	record.atMinute(2);
	record.findings.record(
		{ item: "AP-1", foundBy: "reviewer", text: "Not real.", rejected: true },
		sessionOne,
	);
	record.workItems.edit({ item: "AP-2", title: "The second, renamed" }, api);
	record.atMinute(3);
	record.claims.finish({ item: "AP-1", session: 1 });
	const items = ["AP-1", "AP-2", "AP-3"];

	const last = record.lastOf(...items);

	assert.deepEqual(
		items.map((item) => last.get(item)),
		items.map((item) => firstInFeedOf(record, item)),
	);
});

test("an entry that names a work item as a defect's cause is not its last", () => {
	const { atMinute, claims, lastWhatOf } = recordWithTasks();
	atMinute(1);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(2);
	claims.finish({ item: "AP-1", session: 1 });
	atMinute(3);
	const defect = claims.beginOnNewItem(
		{ ...task("AP", "A fault"), kind: "defect" },
		1,
	);
	atMinute(4);
	claims.finish({ item: defect, session: 1, cause: "AP-1" });

	assert.deepEqual(lastWhatOf("AP-1"), {
		what: "item-finished",
		at: "2026-12-04T12:02:00Z",
	});
	assert.equal(lastWhatOf(defect)?.at, "2026-12-04T12:04:00Z");
});

test("the open work put in order is not the last entry of a work item it names", () => {
	const { atMinute, workItems, lastWhatOf } = recordWithTasks();
	atMinute(5);
	workItems.setOrder({ project: "AP", items: ["AP-2"] }, api);

	assert.deepEqual(lastWhatOf("AP-2"), {
		what: "item-created",
		at: "2026-12-04T12:00:00Z",
	});
});

test("a commit that names a work item is not its last entry", () => {
	const { atMinute, commits, lastWhatOf } = recordWithTasks();
	atMinute(5);
	const commit = stateCommit(commitId("a1"), [], { message: "AP-1: a change" });
	commits.takeState({ project: "AP", commits: [commit], branches: [] }, api);

	assert.deepEqual(lastWhatOf("AP-1"), {
		what: "item-created",
		at: "2026-12-04T12:00:00Z",
	});
});

test("the last entry has the work item's title, slice and epic as they are now", () => {
	const { atMinute, claims, slices, epics, workItems, lastOf } =
		recordWithTasks();
	slices.create({ project: "AP", title: "You see it", description: "" }, api);
	epics.create({ project: "AP", title: "Quality", description: "" }, api);
	workItems.place({ item: "AP-1", slice: 1 }, api);
	workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);
	workItems.edit({ item: "AP-1", title: "The first, renamed" }, api);
	atMinute(5);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(6);
	slices.edit({ project: "AP", slice: 1, title: "You read it" }, api);

	const last = lastOf("AP-1").get("AP-1");

	assert.deepEqual(
		[last?.what, last?.itemTitle, last?.itemSlice, last?.itemEpic],
		[
			"item-claimed",
			"The first, renamed",
			{ number: 1, title: "You read it" },
			{ number: 1, title: "Quality" },
		],
	);
});

test("a work item in no slice and no epic has neither key in its last entry", () => {
	const { lastOf } = recordWithTasks();

	const last = lastOf("AP-1").get("AP-1");

	assert.ok(last);
	assert.equal("itemSlice" in last || "itemEpic" in last, false);
});

test("only the work items asked for are answered", () => {
	const { lastOf } = recordWithTasks();

	assert.deepEqual([...lastOf("AP-3", "AP-1").keys()].sort(), ["AP-1", "AP-3"]);
});

test("no work item asked for answers nothing", () => {
	const { lastOf } = recordWithTasks();

	assert.equal(lastOf().size, 0);
});

test("a work item of another project and an id that is no work item are not answered", () => {
	const { lastOf } = recordWithTasks();

	assert.deepEqual([...lastOf("BP-1", "AP-99", "AP-1").keys()], ["AP-1"]);
});

test("another project's work item of the same number keeps its own last entry", () => {
	const { atMinute, notes, activityFeed, lastWhatOf } = recordWithTasks();
	atMinute(5);
	notes.add({ item: "BP-1", text: "A remark." }, api);

	assert.equal(lastWhatOf("AP-1")?.what, "item-created");
	assert.equal(
		activityFeed.getLastOf("BP", ["BP-1"]).get("BP-1")?.what,
		"note-added",
	);
});

test("reading the last entries adds no event", () => {
	const { log, lastOf } = recordWithTasks();
	const before = log.getEvents("AP").length;

	lastOf("AP-1", "AP-2");

	assert.equal(log.getEvents("AP").length, before);
});

test("the last entries of a project that does not exist are refused", () => {
	const { activityFeed } = recordWithTasks();

	assert.throws(
		() => activityFeed.getLastOf("XY", ["AP-1"]),
		UnknownProjectError,
	);
});
