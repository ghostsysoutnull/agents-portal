import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import type { WorkItems } from "../../src/record/work-items.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// Session 1 claims the work item at one minute after noon and finishes it at
	// another.
	readonly claimAndFinish: (
		item: string,
		claimed: number,
		done: number,
	) => void;
};

// The project AP has the tasks AP-1, AP-2 and AP-3, and the session 1, opened
// at noon.
function recordWithThreeTasks(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const title of ["The first", "The second", "The third"]) {
		record.workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const atMinute = (minutes: number) => {
		now = noon.add({ minutes });
	};
	return {
		...record,
		atMinute,
		claimAndFinish: (item, claimed, done) => {
			atMinute(claimed);
			record.claims.begin({ item, session: 1 });
			atMinute(done);
			record.claims.finish({ item, session: 1 });
		},
	};
}

// The last done work items of AP, each as its id and when it was marked done.
function lastDone(workItems: WorkItems, limit = 10) {
	return workItems
		.getLastDone("AP", limit)
		.map(({ id, doneAt }) => ({ id, doneAt: doneAt.toString() }));
}

test("a project with nothing done has no last done work items", () => {
	const { workItems } = recordWithThreeTasks();

	assert.deepEqual(workItems.getLastDone("AP", 10), []);
});

test("a done work item says when it was marked done", () => {
	const { claimAndFinish, workItems } = recordWithThreeTasks();

	claimAndFinish("AP-1", 5, 10);

	assert.deepEqual(lastDone(workItems), [
		{ id: "AP-1", doneAt: "2026-12-04T12:10:00Z" },
	]);
});

test("a done work item comes whole, with its kind, title and status", () => {
	const { claimAndFinish, workItems } = recordWithThreeTasks();

	claimAndFinish("AP-1", 5, 10);

	const whole = workItems
		.getLastDone("AP", 10)
		.map(({ doneAt: _doneAt, ...workItem }) => workItem);
	assert.deepEqual(whole, [workItems.get("AP-1")]);
});

test("a done defect comes with its cause", () => {
	const { atMinute, claimAndFinish, claims, workItems } =
		recordWithThreeTasks();
	claimAndFinish("AP-1", 5, 10);
	const defect = workItems.create(
		{ project: "AP", kind: "defect", title: "A fault", description: "" },
		api,
	);
	claims.begin({ item: defect, session: 1 });
	atMinute(20);

	claims.finish({ item: defect, session: 1, cause: "AP-1" });

	const causes = workItems
		.getLastDone("AP", 1)
		.map(({ id, cause }) => ({ id, cause }));
	assert.deepEqual(causes, [{ id: defect, cause: "AP-1" }]);
});

test("the last done work items are newest first", () => {
	const { claimAndFinish, workItems } = recordWithThreeTasks();
	claimAndFinish("AP-2", 5, 10);

	claimAndFinish("AP-1", 15, 20);

	const ids = lastDone(workItems).map(({ id }) => id);
	assert.deepEqual(ids, ["AP-1", "AP-2"]);
});

test("only as many done work items as asked for are given, the newest", () => {
	const { claimAndFinish, workItems } = recordWithThreeTasks();
	claimAndFinish("AP-3", 1, 2);
	claimAndFinish("AP-1", 11, 12);
	claimAndFinish("AP-2", 21, 22);

	const ids = lastDone(workItems, 2).map(({ id }) => id);

	assert.deepEqual(ids, ["AP-2", "AP-1"]);
});

test("open and started work items are not among the done", () => {
	const { claimAndFinish, claims, workItems } = recordWithThreeTasks();
	claimAndFinish("AP-1", 5, 10);

	claims.begin({ item: "AP-2", session: 1 });

	const ids = lastDone(workItems).map(({ id }) => id);
	assert.deepEqual(ids, ["AP-1"]);
});

test("work items marked done by one handoff are in the reverse of the order it named them", () => {
	const { atMinute, claims, handoffs, workItems } = recordWithThreeTasks();
	claims.begin({ item: "AP-2", session: 1 });
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(30);

	handoffs.record({
		project: "AP",
		session: 1,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [{ item: "AP-2" }, { item: "AP-1" }],
		itemsLeft: [],
	});

	assert.deepEqual(lastDone(workItems), [
		{ id: "AP-1", doneAt: "2026-12-04T12:30:00Z" },
		{ id: "AP-2", doneAt: "2026-12-04T12:30:00Z" },
	]);
});

test("work items finished at one moment are in the reverse of the order they were finished", () => {
	const { atMinute, claims, workItems } = recordWithThreeTasks();
	atMinute(30);
	claims.begin({ item: "AP-2", session: 1 });
	claims.finish({ item: "AP-2", session: 1 });

	claims.begin({ item: "AP-1", session: 1 });
	claims.finish({ item: "AP-1", session: 1 });

	const ids = lastDone(workItems).map(({ id }) => id);
	assert.deepEqual(ids, ["AP-1", "AP-2"]);
});

test("the last done work items of a project that does not exist are refused", () => {
	const { workItems } = recordWithThreeTasks();

	const readUnknown = () => workItems.getLastDone("XY", 10);

	assert.throws(readUnknown, UnknownProjectError);
});
