import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import { EpicStandings } from "../../src/record/epic-standings.ts";
import type { Actor } from "../../src/record/event.ts";
import { SliceStandings } from "../../src/record/slice-standings.ts";
import type { WorkItems } from "../../src/record/work-items.ts";

const api: Actor = { kind: "api" };
const aGroup = { project: "AP", title: "A group", description: "" };

function recordWithSlicesAndEpics(count: number) {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => Temporal.Instant.from("2026-12-04T12:00:00Z"),
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (let each = 0; each < count; each++) {
		record.slices.create(aGroup, api);
		record.epics.create(aGroup, api);
	}
	return record;
}

function countingWorkItemsOf(workItems: WorkItems) {
	const reads = { count: 0 };
	const counting: Pick<WorkItems, "getAll"> = {
		getAll(project) {
			reads.count++;
			return workItems.getAll(project);
		},
	};
	return { counting, reads };
}

test("the standings of every slice read the work items once, however many slices there are", () => {
	const record = recordWithSlicesAndEpics(5);
	const { counting, reads } = countingWorkItemsOf(record.workItems);
	const standings = new SliceStandings(record.slices, counting);

	const all = standings.getAll("AP");

	assert.equal(all.length, 5);
	assert.equal(reads.count, 1);
});

test("the standings of every epic read the work items once, however many epics there are", () => {
	const record = recordWithSlicesAndEpics(5);
	const { counting, reads } = countingWorkItemsOf(record.workItems);
	const standings = new EpicStandings(record.epics, counting);

	const all = standings.getAll("AP");

	assert.equal(all.length, 5);
	assert.equal(reads.count, 1);
});

test("the standing of a slice among all is the one getOf answers for it", () => {
	const record = recordWithSlicesAndEpics(2);
	record.workItems.create({ ...aGroup, kind: "task", slice: 2 }, api);

	const all = record.sliceStandings.getAll("AP");

	assert.deepEqual(
		all.map(({ standing }) => standing),
		[1, 2].map((slice) =>
			record.sliceStandings.getOf({ project: "AP", slice }),
		),
	);
});

test("the standing of an epic among all is the one getOf answers for it", () => {
	const record = recordWithSlicesAndEpics(2);
	record.workItems.create({ ...aGroup, kind: "task", epic: 2 }, api);

	const all = record.epicStandings.getAll("AP");

	assert.deepEqual(
		all.map(({ standing }) => standing),
		[1, 2].map((epic) => record.epicStandings.getOf({ project: "AP", epic })),
	);
});

test("the standings of all slices follow the order set for the slices, not their numbers", () => {
	const record = recordWithSlicesAndEpics(3);
	record.slices.setOrder({ project: "AP", slices: [3, 1, 2] }, api);

	const all = record.sliceStandings.getAll("AP");

	assert.deepEqual(
		all.map(({ group }) => group.number),
		[3, 1, 2],
	);
});
