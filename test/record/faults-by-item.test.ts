import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has ten tasks, AP-1 to AP-10, titled "Task 1" to "Task 10",
// and the project XY has the task XY-1. All were made at noon, and all are
// open. Session 1 of AP holds nothing.
function recordWithTasks(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (let number = 1; number <= 10; number += 1) {
		record.workItems.create(
			{ project: "AP", kind: "task", title: `Task ${number}`, description: "" },
			api,
		);
	}
	record.workItems.create(
		{ project: "XY", kind: "task", title: "One of XY", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function minute(minutes: number): Temporal.Instant {
	return noon.add({ minutes });
}

// A fault on a work item, found by the reviewer, in the work of a name.
function recordFault(record: Setup, item: string, countsAgainst = "developer") {
	return record.findings.record(
		{ item, foundBy: "reviewer", countsAgainst, text: "A fault." },
		sessionOne,
	);
}

function recordRejected(record: Setup, item: string): void {
	record.findings.record(
		{ item, foundBy: "reviewer", rejected: true, text: "Not real." },
		sessionOne,
	);
}

// A finding for later on a work item, about AP-10.
function recordForLater(record: Setup, item: string): void {
	record.findings.record(
		{ item, foundBy: "reviewer", forLater: "AP-10", text: "For later." },
		sessionOne,
	);
}

// Session 1 claims the work item, which leaves it started.
function start(record: Setup, item: string): void {
	record.claims.begin({ item, session: 1 });
}

// Session 1 claims the work item and marks it done, at the clock's time.
function markDone(record: Setup, item: string): void {
	record.claims.begin({ item, session: 1 });
	record.claims.finish({ item, session: 1 });
}

function rowsIn(record: Setup, from?: Temporal.Instant, project = "AP") {
	return record.totals.getOf(project, from).faultsByItem;
}

function idsIn(record: Setup, from?: Temporal.Instant): string[] {
	return rowsIn(record, from).map((row) => row.id);
}

// Of each row: its id, its faults as name and count, and its rejected findings.
function countsIn(record: Setup, from?: Temporal.Instant) {
	return rowsIn(record, from).map((row) => [
		row.id,
		row.faults.map(({ name, count }) => [name, count]),
		row.findingsRejected,
	]);
}

// A row

test("a project with no finding has no row of faults by work item", () => {
	const record = recordWithTasks();

	assert.deepEqual(rowsIn(record), []);
});

test("a work item with a fault that is then marked done has a row with each key", () => {
	const record = recordWithTasks();
	record.atMinute(5);
	recordFault(record, "AP-1");
	record.atMinute(9);
	markDone(record, "AP-1");
	record.atMinute(20);

	const [row, ...others] = rowsIn(record);

	assert.deepEqual(
		[
			others,
			row?.id,
			row?.title,
			row?.status,
			row?.doneAt?.toString(),
			row?.faults,
			row?.findingsRejected,
			row?.findingsBefore,
		],
		[
			[],
			"AP-1",
			"Task 1",
			"done",
			minute(9).toString(),
			[{ name: "developer", count: 1 }],
			0,
			0,
		],
	);
});

test("a started work item's row has its status and no time of being done", () => {
	const record = recordWithTasks();
	start(record, "AP-1");
	recordFault(record, "AP-1");

	const [row] = rowsIn(record);

	assert.deepEqual(
		[row?.status, row !== undefined && "doneAt" in row],
		["started", false],
	);
});

test("an open work item's row has its status and no time of being done", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");

	const [row] = rowsIn(record);

	assert.deepEqual(
		[row?.status, row !== undefined && "doneAt" in row],
		["open", false],
	);
});

test("the row has the title the work item has now", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	record.workItems.edit({ item: "AP-1", title: "A new title" }, api);

	assert.deepEqual(
		rowsIn(record).map((row) => row.title),
		["A new title"],
	);
});

// The faults of a row

test("two faults against one name are one entry with a count of 2", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	recordFault(record, "AP-1");

	assert.deepEqual(countsIn(record), [["AP-1", [["developer", 2]], 0]]);
});

test("the entries of a row are ordered by name, a capital first", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1", "main");
	recordFault(record, "AP-1", "developer");
	recordFault(record, "AP-1", "Reviewer");
	recordFault(record, "AP-1", "main");

	assert.deepEqual(countsIn(record), [
		[
			"AP-1",
			[
				["Reviewer", 1],
				["developer", 1],
				["main", 2],
			],
			0,
		],
	]);
});

test("two names that differ by a capital letter are two entries", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1", "developer");
	recordFault(record, "AP-1", "Developer");

	assert.deepEqual(countsIn(record), [
		[
			"AP-1",
			[
				["Developer", 1],
				["developer", 1],
			],
			0,
		],
	]);
});

test("the faults of two work items are counted on each", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1", "main");
	recordFault(record, "AP-2", "developer");
	recordFault(record, "AP-2", "developer");

	assert.deepEqual(countsIn(record), [
		["AP-1", [["main", 1]], 0],
		["AP-2", [["developer", 2]], 0],
	]);
});

// Rejected, withdrawn and for later

test("a work item with a rejected finding alone has a row with no fault", () => {
	const record = recordWithTasks();
	recordRejected(record, "AP-1");

	assert.deepEqual(countsIn(record), [["AP-1", [], 1]]);
});

test("a fault rejected later is a rejected finding of its row", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(countsIn(record), [["AP-1", [], 1]]);
});

test("a work item whose one fault was withdrawn has no row", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(rowsIn(record), []);
});

test("a work item with a finding for later alone has no row", () => {
	const record = recordWithTasks();
	recordForLater(record, "AP-1");

	assert.deepEqual(rowsIn(record), []);
});

test("a withdrawn fault and a finding for later beside a fault are not counted", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1", "main");
	recordFault(record, "AP-1", "main");
	recordForLater(record, "AP-1");
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);

	assert.deepEqual(countsIn(record), [["AP-1", [["main", 1]], 0]]);
});

// The order of the rows

test("the work items stand in the order they were marked done, not the order they were created", () => {
	const record = recordWithTasks();
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		recordFault(record, item);
	}
	record.atMinute(1);
	markDone(record, "AP-3");
	record.atMinute(2);
	markDone(record, "AP-1");
	record.atMinute(3);
	markDone(record, "AP-2");

	assert.deepEqual(idsIn(record), ["AP-3", "AP-1", "AP-2"]);
});

test("two work items marked done at the same moment stand as the log has them", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	recordFault(record, "AP-2");
	record.atMinute(1);
	markDone(record, "AP-2");
	markDone(record, "AP-1");

	assert.deepEqual(idsIn(record), ["AP-2", "AP-1"]);
});

test("a work item that is not done stands after the done, though it was created first", () => {
	const record = recordWithTasks();
	start(record, "AP-1");
	recordFault(record, "AP-1");
	recordFault(record, "AP-2");
	recordFault(record, "AP-3");
	record.atMinute(1);
	markDone(record, "AP-3");
	record.atMinute(2);
	markDone(record, "AP-2");

	assert.deepEqual(idsIn(record), ["AP-3", "AP-2", "AP-1"]);
});

test("the work items that are not done stand by the number of their ids, AP-9 before AP-10", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-10");
	recordFault(record, "AP-9");
	recordFault(record, "AP-2");

	assert.deepEqual(idsIn(record), ["AP-2", "AP-9", "AP-10"]);
});

// Archived work items

test("a work item archived and brought back has the status it had", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	record.archive.archiveWorkItem("AP-1", api);
	record.archive.restoreWorkItem("AP-1", api);

	assert.deepEqual(
		rowsIn(record).map((row) => [row.id, row.status]),
		[["AP-1", "open"]],
	);
});

test("a work item archived and never done has no time of being done, and stands after the done", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	recordFault(record, "AP-2");
	record.archive.archiveWorkItem("AP-1", api);
	record.atMinute(1);
	markDone(record, "AP-2");

	assert.deepEqual(
		rowsIn(record).map((row) => [row.id, row.status, "doneAt" in row]),
		[
			["AP-2", "done", true],
			["AP-1", "archived", false],
		],
	);
});

// The period

test("a work item whose findings were all recorded before the period has no row", () => {
	const record = recordWithTasks();
	record.atMinute(5);
	recordFault(record, "AP-1");
	recordRejected(record, "AP-1");
	record.atMinute(10);

	assert.deepEqual(rowsIn(record, minute(6)), []);
});

test("a row of a period counts the findings recorded in it, the very time of its start included", () => {
	const record = recordWithTasks();
	record.atMinute(5);
	recordFault(record, "AP-1", "main");
	recordRejected(record, "AP-1");
	record.atMinute(6);
	recordFault(record, "AP-1", "main");
	record.atMinute(7);
	recordRejected(record, "AP-1");
	record.atMinute(10);

	assert.deepEqual(
		[countsIn(record, minute(6)), countsIn(record)],
		[[["AP-1", [["main", 1]], 1]], [["AP-1", [["main", 2]], 2]]],
	);
});

test("a fault recorded before the period and rejected in it is in no row of the period", () => {
	const record = recordWithTasks();
	record.atMinute(5);
	recordFault(record, "AP-1");
	record.atMinute(7);
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);
	record.atMinute(10);

	assert.deepEqual(rowsIn(record, minute(6)), []);
});

test("a period leaves rows out and keeps the order of the others", () => {
	const record = recordWithTasks();
	record.atMinute(1);
	recordFault(record, "AP-2");
	record.atMinute(6);
	recordFault(record, "AP-1");
	recordFault(record, "AP-3");
	recordFault(record, "AP-4");
	record.atMinute(7);
	markDone(record, "AP-4");
	record.atMinute(8);
	markDone(record, "AP-2");
	record.atMinute(9);
	markDone(record, "AP-1");

	assert.deepEqual(
		[idsIn(record), idsIn(record, minute(6))],
		[
			["AP-4", "AP-2", "AP-1", "AP-3"],
			["AP-4", "AP-1", "AP-3"],
		],
	);
});

// The findings from before the period

test("with no period, each row has no finding from before it", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1");
	recordRejected(record, "AP-2");

	assert.deepEqual(
		rowsIn(record).map((row) => [row.id, row.findingsBefore]),
		[
			["AP-1", 0],
			["AP-2", 0],
		],
	);
});

test("a row of a period counts the faults and the rejected findings recorded before it", () => {
	const record = recordWithTasks();
	record.atMinute(1);
	recordFault(record, "AP-1");
	recordFault(record, "AP-1");
	recordRejected(record, "AP-1");
	recordFault(record, "AP-2");
	record.atMinute(6);
	recordFault(record, "AP-1");
	recordFault(record, "AP-2");
	recordFault(record, "AP-3");
	record.atMinute(10);

	assert.deepEqual(
		rowsIn(record, minute(6)).map((row) => [row.id, row.findingsBefore]),
		[
			["AP-1", 3],
			["AP-2", 1],
			["AP-3", 0],
		],
	);
});

test("a fault from before the period that was rejected in it counts once among the findings before it", () => {
	const record = recordWithTasks();
	record.atMinute(1);
	recordFault(record, "AP-1");
	record.atMinute(6);
	recordFault(record, "AP-1");
	record.findings.reject({ item: "AP-1", number: 1 }, sessionOne);
	record.atMinute(10);

	assert.deepEqual(
		rowsIn(record, minute(6)).map((row) => [row.id, row.findingsBefore]),
		[["AP-1", 1]],
	);
});

test("a withdrawn finding and one for later from before the period are not among the findings before it", () => {
	const record = recordWithTasks();
	record.atMinute(1);
	recordFault(record, "AP-1");
	recordForLater(record, "AP-1");
	record.findings.withdraw({ item: "AP-1", number: 1 }, sessionOne);
	record.atMinute(6);
	recordFault(record, "AP-1");
	record.atMinute(10);

	assert.deepEqual(
		rowsIn(record, minute(6)).map((row) => [row.id, row.findingsBefore]),
		[["AP-1", 0]],
	);
});

// Another project

test("another project's work item with a fault has no row in this project, and its own row in its own", () => {
	const record = recordWithTasks();
	recordFault(record, "XY-1");

	assert.deepEqual(
		[idsIn(record), rowsIn(record, undefined, "XY").map((row) => row.id)],
		[[], ["XY-1"]],
	);
});

// What adds up

test("the rows add up to the headline's faults caught and findings rejected", () => {
	const record = recordWithTasks();
	recordFault(record, "AP-1", "main");
	recordFault(record, "AP-1", "developer");
	recordRejected(record, "AP-1");
	recordFault(record, "AP-2", "main");
	recordFault(record, "AP-2", "main");
	record.findings.withdraw({ item: "AP-2", number: 2 }, sessionOne);
	recordForLater(record, "AP-3");
	recordRejected(record, "AP-4");
	markDone(record, "AP-1");

	const rows = rowsIn(record);
	const { faultsCaught, findingsRejected } = record.totals.getOf("AP");
	const sum = (numbers: readonly number[]) =>
		numbers.reduce((total, number) => total + number, 0);

	assert.deepEqual(
		[
			sum(rows.flatMap((row) => row.faults.map(({ count }) => count))),
			sum(rows.map((row) => row.findingsRejected)),
		],
		[faultsCaught, findingsRejected],
	);
	assert.deepEqual([faultsCaught, findingsRejected], [3, 2]);
});
