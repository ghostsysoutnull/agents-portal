import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

// AP-142: a done retrospective's summary is the closing note the Item page
// shows, found in its work item's history.

const noon = Temporal.Instant.from("2026-12-06T12:00:00Z");
const api: Actor = { kind: "api" };
const NOTE = "Retrospective 1 sorted 12 findings.\n\nDone: three kinds made.";

// The project AP with the task AP-1 and the sessions 1 and 2. Session 1
// starts retrospective 1, whose work item is AP-2.
function recordUnderWay(): PortalRecord {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.retrospectives.start({ project: "AP", session: 1 });
	return record;
}

function summaryOf(record: PortalRecord, number = 1): string | undefined {
	const retrospective = record.retrospectives
		.getAll("AP")
		.find((one) => one.number === number);
	assert.ok(retrospective !== undefined);
	return retrospective.summary;
}

function hasSummary(record: PortalRecord, number = 1): boolean {
	const retrospective = record.retrospectives
		.getAll("AP")
		.find((one) => one.number === number);
	assert.ok(retrospective !== undefined);
	return "summary" in retrospective;
}

function handoffBy(session: number, items: readonly string[]) {
	return {
		project: "AP",
		session,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: items.map((item) => ({ item })),
		itemsLeft: [],
	};
}

test("a done retrospective's summary is its closing note, whole", () => {
	const record = recordUnderWay();

	record.claims.finish({ item: "AP-2", session: 1, closingNote: NOTE });

	assert.equal(summaryOf(record), NOTE);
});

test("a retrospective under way has no summary", () => {
	const record = recordUnderWay();
	record.notes.add(
		{ item: "AP-2", text: "A note." },
		{
			kind: "session",
			session: 1,
		},
	);

	assert.equal(hasSummary(record), false);
});

test("a retrospective finished with no closing note has no summary", () => {
	const record = recordUnderWay();

	record.claims.finish({ item: "AP-2", session: 1 });

	assert.equal(hasSummary(record), false);
});

test("a note of another session right before the finish is no summary", () => {
	const record = recordUnderWay();
	record.notes.add(
		{ item: "AP-2", text: "Another's note." },
		{
			kind: "session",
			session: 2,
		},
	);

	record.claims.finish({ item: "AP-2", session: 1 });

	assert.equal(hasSummary(record), false);
});

test("a retrospective edited to a defect and finished with a note and a cause has the note as its summary", () => {
	const record = recordUnderWay();
	record.workItems.edit({ item: "AP-2", kind: "defect" }, api);

	record.claims.finish({
		item: "AP-2",
		session: 1,
		closingNote: NOTE,
		cause: "AP-1",
	});

	assert.equal(summaryOf(record), NOTE);
});

test("a handoff right after a note of its session takes that note as the summary", () => {
	const record = recordUnderWay();
	record.notes.add(
		{ item: "AP-2", text: NOTE },
		{ kind: "session", session: 1 },
	);

	record.handoffs.record(handoffBy(1, ["AP-2"]));

	assert.equal(summaryOf(record), NOTE);
});

test("a handoff with no note before it gives no summary", () => {
	const record = recordUnderWay();

	record.handoffs.record(handoffBy(1, ["AP-2"]));

	assert.equal(hasSummary(record), false);
});

test("a closing note of whitespace alone is the summary as recorded", () => {
	const record = recordUnderWay();

	record.claims.finish({ item: "AP-2", session: 1, closingNote: "   " });

	assert.equal(summaryOf(record), "   ");
});

test("each of two done retrospectives has its own summary", () => {
	const record = recordUnderWay();
	record.claims.finish({ item: "AP-2", session: 1, closingNote: "First." });
	record.retrospectives.start({ project: "AP", session: 2 });

	record.claims.finish({ item: "AP-3", session: 2, closingNote: "Second." });

	assert.equal(summaryOf(record, 1), "First.");
	assert.equal(summaryOf(record, 2), "Second.");
});
