import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import { CauseNotStatedError } from "../../src/record/cause-not-stated-error.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { NotADefectError } from "../../src/record/not-a-defect-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionTwo: Actor = { kind: "session", session: 2 };

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// The details of every item-edited event of the project AP, oldest first.
	readonly getEdits: () => readonly object[];
};

// The project AP has the task AP-1, the feature AP-2 and the defect AP-3,
// created at noon, and the sessions 1 and 2, opened at noon. The project XY
// has the task XY-1.
function recordWithThreeWorkItems(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const kind of ["task", "feature", "defect"] as const) {
		record.workItems.create(
			{
				project: "AP",
				kind,
				title: `The ${kind}`,
				description: `What the ${kind} is.`,
			},
			api,
		);
	}
	record.workItems.create(
		{ project: "XY", kind: "task", title: "The task", description: "" },
		api,
	);
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		getEdits: () => record.log.getEvents("AP").flatMap(editDetailsOf),
	};
}

function editDetailsOf(event: RecordedEvent): object[] {
	return event.kind === "item-edited" ? [event.details] : [];
}

// Session 1 claims the work item at minute 10 and finishes it at minute 20,
// naming its cause if it has one.
function finishBySessionOne(setup: Setup, item: string, cause?: string): void {
	setup.atMinute(10);
	setup.claims.begin({ item, session: 1 });
	setup.atMinute(20);
	setup.claims.finish({
		item,
		session: 1,
		...(cause === undefined ? {} : { cause }),
	});
}

test("an edit of the title leaves the description and the kind as they are", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", title: "A title that stands alone" }, api);

	assert.deepEqual(workItems.get("AP-1"), {
		id: "AP-1",
		kind: "task",
		title: "A title that stands alone",
		description: "What the task is.",
		status: "open",
	});
});

test("an edit of the description leaves the title and the kind as they are", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", description: "Said by itself." }, api);

	assert.deepEqual(workItems.get("AP-1"), {
		id: "AP-1",
		kind: "task",
		title: "The task",
		description: "Said by itself.",
		status: "open",
	});
});

test("an edit of the kind leaves the title and the description as they are", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", kind: "feature" }, api);

	assert.deepEqual(workItems.get("AP-1"), {
		id: "AP-1",
		kind: "feature",
		title: "The task",
		description: "What the task is.",
		status: "open",
	});
});

test("an edit can change the title, the description and the kind at once", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit(
		{ item: "AP-2", kind: "task", title: "New", description: "Also new." },
		api,
	);

	assert.deepEqual(workItems.get("AP-2"), {
		id: "AP-2",
		kind: "task",
		title: "New",
		description: "Also new.",
		status: "open",
	});
});

test("an edit can empty the description", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", description: "" }, api);

	assert.equal(workItems.get("AP-1").description, "");
});

test("the newest of several edits of one value is the one the work item has", () => {
	const { workItems, atMinute } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-1", title: "The second title" }, api);
	atMinute(5);
	workItems.edit({ item: "AP-1", description: "Changed in between." }, api);
	atMinute(9);

	workItems.edit({ item: "AP-1", title: "The third title" }, api);

	const { title, description } = workItems.get("AP-1");
	assert.deepEqual(
		{ title, description },
		{ title: "The third title", description: "Changed in between." },
	);
});

test("an edit leaves the other work items as they are, in the order they were created", () => {
	const { workItems } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-2", title: "Edited first" }, api);
	workItems.edit({ item: "AP-1", title: "Edited second" }, api);

	const titles = [...workItems.getAll("AP"), ...workItems.getAll("XY")].map(
		({ id, title }) => `${id} ${title}`,
	);
	assert.deepEqual(titles, [
		"AP-1 Edited second",
		"AP-2 Edited first",
		"AP-3 The defect",
		"XY-1 The task",
	]);
});

test("the event of an edit holds only the values that differ", () => {
	const { workItems, getEdits } = recordWithThreeWorkItems();

	workItems.edit(
		{
			item: "AP-1",
			kind: "task",
			title: "The task",
			description: "The one value that differs.",
		},
		api,
	);

	assert.deepEqual(getEdits(), [
		{ item: "AP-1", description: "The one value that differs." },
	]);
});

test("a value differs when it is not the one an earlier edit gave", () => {
	const { workItems, getEdits } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-1", title: "The second title" }, api);

	workItems.edit({ item: "AP-1", title: "The task", kind: "task" }, api);

	assert.deepEqual(getEdits(), [
		{ item: "AP-1", title: "The second title" },
		{ item: "AP-1", title: "The task" },
	]);
});

test("a value that differs only by white space differs, and is kept as it was given", () => {
	const { workItems, getEdits } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", title: " The task " }, api);

	assert.deepEqual(getEdits(), [{ item: "AP-1", title: " The task " }]);
});

test("an edit in which nothing differs adds no event", () => {
	const { workItems, log } = recordWithThreeWorkItems();
	const before = log.getEvents("AP").length;

	workItems.edit(
		{
			item: "AP-1",
			kind: "task",
			title: "The task",
			description: "What the task is.",
		},
		sessionTwo,
	);

	assert.equal(log.getEvents("AP").length, before);
});

test("the event of an edit says who made it and when", () => {
	const { workItems, log, atMinute } = recordWithThreeWorkItems();
	atMinute(7);

	workItems.edit({ item: "AP-1", title: "Edited by a session" }, sessionTwo);

	const edits = log
		.getEvents("AP")
		.filter((event) => event.kind === "item-edited")
		.map(({ actor, at }) => ({ actor, at: at.toString() }));
	assert.deepEqual(edits, [{ actor: sessionTwo, at: "2026-12-04T12:07:00Z" }]);
});

test("an edit of a work item that does not exist is refused", () => {
	const { workItems } = recordWithThreeWorkItems();

	assert.throws(
		() => workItems.edit({ item: "AP-9", title: "Of nothing" }, api),
		UnknownWorkItemError,
	);
});

test("a refused edit adds no event", () => {
	const { workItems, log } = recordWithThreeWorkItems();
	const before = log.getEvents("AP").length;

	assert.throws(() =>
		workItems.edit({ item: "AP-9", title: "Of nothing" }, api),
	);

	assert.equal(log.getEvents("AP").length, before);
});

test("an edit of a started work item leaves it started and held", () => {
	const { workItems, claims, atMinute } = recordWithThreeWorkItems();
	atMinute(10);
	claims.begin({ item: "AP-2", session: 2 });
	atMinute(15);

	workItems.edit({ item: "AP-2", title: "Edited while held" }, api);

	const holders = claims
		.getHeld("AP")
		.map(({ item, session }) => ({ item, session }));
	assert.equal(workItems.get("AP-2").status, "started");
	assert.deepEqual(holders, [{ item: "AP-2", session: 2 }]);
});

test("a done work item can be edited and stays done", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-2");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-2", title: "Edited when done" }, api);

	const { title, status } = setup.workItems.get("AP-2");
	assert.deepEqual(
		{ title, status },
		{ title: "Edited when done", status: "done" },
	);
});

test("a work item done before its edit is listed as done with its newest title", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-2");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-2", title: "Edited when done" }, api);

	const titles = setup.workItems.getLastDone("AP", 5).map(({ title }) => title);
	assert.deepEqual(titles, ["Edited when done"]);
});

test("a work item's history lists its edits among its other events, in order", () => {
	const { workItems, claims, atMinute } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-2", title: "Edited before the claim" }, api);
	atMinute(10);
	claims.begin({ item: "AP-2", session: 1 });
	atMinute(15);
	workItems.edit({ item: "AP-2", kind: "task" }, sessionTwo);
	workItems.edit({ item: "AP-1", title: "Another work item's edit" }, api);

	const kinds = workItems.getHistory("AP-2").map((event) => event.kind);

	assert.deepEqual(kinds, [
		"item-created",
		"item-edited",
		"item-claimed",
		"item-edited",
	]);
});

test("the briefing lists an open work item with its newest kind and title", () => {
	const { workItems, briefings } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-2", kind: "task", title: "Stands alone" }, api);

	const edited = briefings
		.get("AP")
		.openItems.filter(({ id }) => id === "AP-2");
	assert.deepEqual(edited, [
		{ id: "AP-2", kind: "task", title: "Stands alone" },
	]);
});

test("a defect whose title is edited keeps its cause", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);

	setup.workItems.edit(
		{ item: "AP-3", title: "The same fault, said better" },
		api,
	);

	assert.equal(setup.workItems.get("AP-3").cause, "AP-1");
});

test("a defect changed into another kind has no cause", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	assert.equal(setup.workItems.get("AP-3").cause, undefined);
});

test("a defect changed into another kind is not among the defects its cause item caused", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-3", kind: "feature" }, api);

	assert.deepEqual(setup.workItems.getCausedBy("AP-1"), []);
});

test("a defect changed into another kind has no time it lived", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-1");
	setup.atMinute(40);
	const defect = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "Found later", description: "" },
		api,
	);
	setup.claims.begin({ item: defect, session: 2 });
	setup.atMinute(50);
	setup.claims.finish({ item: defect, session: 2, cause: "AP-1" });

	setup.workItems.edit({ item: defect, kind: "task" }, api);

	assert.equal(setup.times.getOfWorkItem(defect).livedMs, undefined);
});

test("a work item changed back into a defect has no cause until one is recorded again", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);
	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);
	setup.atMinute(35);

	setup.workItems.edit({ item: "AP-3", kind: "defect" }, api);

	assert.equal(setup.workItems.get("AP-3").cause, undefined);
	assert.deepEqual(setup.workItems.getCausedBy("AP-1"), []);
});

test("the cause recorded stays in both histories when the defect changes kind", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	const kindsOf = (item: string) =>
		setup.workItems.getHistory(item).map((event) => event.kind);
	assert.deepEqual(kindsOf("AP-1"), ["item-created", "cause-recorded"]);
	assert.deepEqual(kindsOf("AP-3"), [
		"item-created",
		"item-claimed",
		"cause-recorded",
		"item-finished",
		"item-edited",
	]);
});

test("a defect stays the cause of another defect when it changes kind", () => {
	const setup = recordWithThreeWorkItems();
	const second = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "Caused by AP-3", description: "" },
		api,
	);
	finishBySessionOne(setup, second, "AP-3");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	assert.equal(setup.workItems.get(second).cause, "AP-3");
});

test("a done work item changed into a defect has no cause", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-2");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-2", kind: "defect" }, api);

	const { kind, status, cause } = setup.workItems.get("AP-2");
	assert.deepEqual(
		{ kind, status, cause },
		{ kind: "defect", status: "done", cause: undefined },
	);
});

test("a work item changed into a defect needs a cause to be finished", () => {
	const { workItems, claims, atMinute } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-1", kind: "defect" }, api);
	atMinute(10);
	claims.begin({ item: "AP-1", session: 1 });

	assert.throws(
		() => claims.finish({ item: "AP-1", session: 1 }),
		CauseNotStatedError,
	);
});

test("a work item changed into a defect is finished with its cause", () => {
	const { workItems, claims, atMinute } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-1", kind: "defect" }, api);
	atMinute(10);
	claims.begin({ item: "AP-1", session: 1 });

	claims.finish({ item: "AP-1", session: 1, cause: "AP-2" });

	assert.equal(workItems.get("AP-1").cause, "AP-2");
});

test("a defect changed into another kind is finished without a cause", () => {
	const { workItems, claims, atMinute } = recordWithThreeWorkItems();
	workItems.edit({ item: "AP-3", kind: "task" }, api);
	atMinute(10);
	claims.begin({ item: "AP-3", session: 1 });

	assert.throws(
		() => claims.finish({ item: "AP-3", session: 1, cause: "AP-1" }),
		NotADefectError,
	);
});

test("the totals count a done work item under its newest kind", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-2");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-2", kind: "task" }, api);

	const rows = setup.totals
		.getOf("AP")
		.rows.map(({ kind, itemsDone }) => ({ kind, itemsDone }));
	assert.deepEqual(rows, [{ kind: "task", itemsDone: 1 }]);
});

test("the feed lists an edit with what it changed, in the order title, description, kind", () => {
	const { workItems, activityFeed, atMinute } = recordWithThreeWorkItems();
	atMinute(7);

	workItems.edit(
		{ item: "AP-1", kind: "feature", description: "New.", title: "New" },
		sessionTwo,
	);

	const edits = activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "item-edited")
		.map((entry) => ({ ...entry, at: entry.at.toString() }));
	assert.deepEqual(edits, [
		{
			at: "2026-12-04T12:07:00Z",
			what: "item-edited",
			session: 2,
			item: "AP-1",
			itemTitle: "New",
			changed: ["title", "description", "kind"],
		},
	]);
});

test("the feed's entry of an edit names only what differed", () => {
	const { workItems, activityFeed } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", kind: "feature", title: "The task" }, api);

	const changed = activityFeed
		.getOf("AP")
		.flatMap((entry) => (entry.what === "item-edited" ? [entry.changed] : []));
	assert.deepEqual(changed, [["kind"]]);
});

test("the feed has no entry for an edit in which nothing differs", () => {
	const { workItems, activityFeed } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", title: "The task" }, api);

	const edits = activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "item-edited");
	assert.deepEqual(edits, []);
});

test("the feed's entry of an edit by an API caller names no session", () => {
	const { workItems, activityFeed } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-2", description: "Edited through REST." }, api);

	const edits = activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "item-edited")
		.map((entry) => ({ ...entry, at: entry.at.toString() }));
	assert.deepEqual(edits, [
		{
			at: "2026-12-04T12:00:00Z",
			what: "item-edited",
			item: "AP-2",
			itemTitle: "The feature",
			changed: ["description"],
		},
	]);
});

test("the feed tells a creation by the kind the work item was created with", () => {
	const { workItems, activityFeed } = recordWithThreeWorkItems();

	workItems.edit({ item: "AP-1", kind: "defect" }, api);
	workItems.edit({ item: "AP-3", kind: "task" }, api);

	const creations = activityFeed
		.getOf("AP")
		.filter(({ what }) => what === "item-created" || what === "defect-filed")
		.map(({ what, item }) => `${item} ${what}`)
		.sort();
	assert.deepEqual(creations, [
		"AP-1 item-created",
		"AP-2 item-created",
		"AP-3 defect-filed",
	]);
});

test("a work item changed into a defect keeps the defects it caused", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-1", kind: "defect" }, api);

	const caused = setup.workItems.getCausedBy("AP-1").map(({ id }) => id);
	assert.deepEqual(caused, ["AP-3"]);
});

test("the totals count no defect caused once the defect changed into another kind", () => {
	const setup = recordWithThreeWorkItems();
	finishBySessionOne(setup, "AP-3", "AP-1");
	setup.atMinute(25);
	setup.claims.begin({ item: "AP-1", session: 2 });
	setup.atMinute(28);
	setup.claims.finish({ item: "AP-1", session: 2 });
	setup.atMinute(30);

	setup.workItems.edit({ item: "AP-3", kind: "task" }, api);

	const rows = setup.totals
		.getOf("AP")
		.rows.map(({ kind, itemsDone, defectsCaused }) => ({
			kind,
			itemsDone,
			defectsCaused,
		}));
	assert.deepEqual(rows, [{ kind: "task", itemsDone: 2, defectsCaused: 0 }]);
});

test("a work item changed into a defect is counted as a defect found", () => {
	const { workItems, totals, atMinute } = recordWithThreeWorkItems();
	atMinute(30);

	workItems.edit({ item: "AP-1", kind: "defect" }, api);

	assert.equal(totals.getOf("AP").defectsFound, 2);
});

test("a period that holds a defect's edit and not its creation does not count it as found", () => {
	const { workItems, totals, atMinute } = recordWithThreeWorkItems();
	atMinute(30);

	workItems.edit({ item: "AP-1", kind: "defect" }, api);

	const sinceMinuteTwenty = totals.getOf("AP", noon.add({ minutes: 20 }));
	assert.equal(sinceMinuteTwenty.defectsFound, 0);
});

test("a handoff judges the kind a work item has when it marks it done", () => {
	const { workItems, claims, handoffs, atMinute } = recordWithThreeWorkItems();
	atMinute(10);
	claims.begin({ item: "AP-1", session: 1 });
	atMinute(15);
	workItems.edit({ item: "AP-1", kind: "defect" }, api);
	atMinute(20);

	assert.throws(
		() =>
			handoffs.record({
				project: "AP",
				session: 1,
				done: "What was done.",
				left: "What is left.",
				learned: "What was learned.",
				itemsDone: [{ item: "AP-1" }],
				itemsLeft: [],
			}),
		CauseNotStatedError,
	);
});
