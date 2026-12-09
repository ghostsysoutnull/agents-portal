import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sliceOne = { project: "AP", slice: 1 };
const epicOne = { project: "AP", epic: 1 };

// The project AP has the slice 1, the epic 1, the tasks AP-1 and AP-2, and the
// session 1, which claimed AP-1 and finished it. Both tasks are in the slice
// and the epic.
function recordWithDoneWork(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.slices.create({ project: "AP", title: "A", description: "" }, api);
	record.epics.create(
		{ project: "AP", title: "Quality", description: "" },
		api,
	);
	for (const title of ["A task", "Another task"]) {
		record.workItems.create(
			{ ...sliceOne, ...epicOne, kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.claims.begin({ item: "AP-1", session: 1 });
	record.claims.finish({ item: "AP-1", session: 1 });
	return record;
}

function kindsOf(events: readonly { readonly kind: string }[]): string[] {
	return events.map(({ kind }) => kind);
}

test("an epic brought back is among the project's epics again, with the state its work items give", () => {
	const record = recordWithDoneWork();
	record.archive.archiveWorkItem("AP-2", api);
	record.archive.archiveEpic(epicOne, api);

	record.archive.restoreEpic(epicOne, api);

	assert.deepEqual(record.epics.getArchived("AP"), []);
	assert.deepEqual(
		record.epics.getAll("AP").map(({ number }) => number),
		[1],
	);
	assert.equal(record.epicStandings.getOf(epicOne).state, "all-done");
});

test("the history of a slice holds its archiving and its bringing back", () => {
	const record = recordWithDoneWork();
	record.archive.archiveWorkItem("AP-2", api);

	record.archive.archiveSlice(sliceOne, api);
	record.archive.restoreSlice(sliceOne, api);

	assert.deepEqual(kindsOf(record.slices.getHistory(sliceOne)).slice(-2), [
		"slice-archived",
		"slice-restored",
	]);
});

test("the history of an epic holds its archiving and its bringing back", () => {
	const record = recordWithDoneWork();
	record.archive.archiveWorkItem("AP-2", api);

	record.archive.archiveEpic(epicOne, api);
	record.archive.restoreEpic(epicOne, api);

	assert.deepEqual(kindsOf(record.epics.getHistory(epicOne)).slice(-2), [
		"epic-archived",
		"epic-restored",
	]);
});

test("bringing back a done work item of an archived slice records nothing, and is not refused", () => {
	const record = recordWithDoneWork();
	record.archive.archiveWorkItem("AP-2", api);
	record.archive.archiveSlice(sliceOne, api);
	const eventsBefore = record.log.getEvents("AP").length;

	record.archive.restoreWorkItem("AP-1", api);

	assert.equal(record.log.getEvents("AP").length, eventsBefore);
});

test("archiving a slice or an epic of an unknown project is refused", () => {
	const record = recordWithDoneWork();

	assert.throws(
		() => record.archive.archiveSlice({ project: "ZZ", slice: 1 }, api),
		UnknownProjectError,
	);
	assert.throws(
		() => record.archive.restoreEpic({ project: "ZZ", epic: 1 }, api),
		UnknownProjectError,
	);
});
