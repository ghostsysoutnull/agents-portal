import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

// A case the tests of the last entry miss: a placing names its work item as
// its `item` too.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

test("a placing in a slice is the last entry of the work item it placed", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first", description: "" },
		api,
	);
	record.slices.create(
		{ project: "AP", title: "A slice", description: "" },
		api,
	);
	now = noon.add({ minutes: 5 });
	record.workItems.place({ item: "AP-1", slice: 1 }, api);

	const last = record.activityFeed.getLastOf("AP", ["AP-1"]).get("AP-1");

	assert.deepEqual(
		[last?.what, last?.slice, last?.at.toString()],
		["item-placed", 1, "2026-12-04T12:05:00Z"],
	);
});
