import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const HELD =
	"Work item AP-2 is held by session 1: it can be archived when no session holds it.";
const DONE = "Work item AP-2 is done: done work is not archived.";
const ARCHIVED = "Work item AP-2 is archived: restore it first.";

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// Archives a work item, or brings it back, as an API caller.
	readonly putAway: (item: string) => void;
	readonly bringBack: (item: string) => void;
	// The ids of the project AP's work items in a list.
	readonly getIds: () => readonly string[];
	readonly getArchivedIds: () => readonly string[];
	readonly getOpenIds: () => readonly string[];
	// The kind, the actor and the details of every item-archived and
	// item-restored event of a project, oldest first.
	readonly getArchivings: (project?: string) => readonly object[];
	// The number of events of the project AP.
	readonly countEvents: () => number;
};

// The project AP has the tasks AP-1 to AP-4 and the session 1. The project XY
// has the tasks XY-1 and XY-2.
function recordWithWorkItems(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "AP", "AP", "XY", "XY"]) {
		createTask(record, project);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const idsOf = (workItems: readonly { id: string }[]) =>
		workItems.map((workItem) => workItem.id);
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		putAway: (item) => record.archive.archiveWorkItem(item, api),
		bringBack: (item) => record.archive.restoreWorkItem(item, api),
		getIds: () => idsOf(record.workItems.getAll("AP")),
		getArchivedIds: () => idsOf(record.workItems.getArchived("AP")),
		getOpenIds: () => idsOf(record.workItems.getOpen("AP")),
		getArchivings: (project = "AP") =>
			record.log.getEvents(project).flatMap(archivingOf),
		countEvents: () => record.log.getEvents("AP").length,
	};
}

function createTask(record: PortalRecord, project: string): string {
	return record.workItems.create(
		{ project, kind: "task", title: "A task", description: "" },
		api,
	);
}

function archivingOf({ kind, actor, details }: RecordedEvent): object[] {
	return kind === "item-archived" || kind === "item-restored"
		? [{ kind, actor, details }]
		: [];
}

// Fails unless the call is refused with the line, and nothing was recorded.
function assertRefused(setup: Setup, call: () => void, line: string): void {
	const eventsBefore = setup.countEvents();
	assert.throws(call, { message: line });
	assert.equal(setup.countEvents(), eventsBefore);
}

test("an archived work item has the status archived, and is still read by its id", () => {
	const setup = recordWithWorkItems();
	const before = setup.workItems.get("AP-2");

	setup.putAway("AP-2");

	assert.deepEqual(setup.workItems.get("AP-2"), {
		...before,
		status: "archived",
	});
});

test("an archived work item leaves the project's work items and is among its archived ones", () => {
	const setup = recordWithWorkItems();

	setup.putAway("AP-3");
	setup.putAway("AP-1");

	assert.deepEqual(setup.getIds(), ["AP-2", "AP-4"]);
	assert.deepEqual(setup.getArchivedIds(), ["AP-1", "AP-3"]);
	assert.deepEqual(
		setup.workItems.getArchived("AP")[0],
		setup.workItems.get("AP-1"),
	);
});

test("archiving records the work item and who did it", () => {
	const setup = recordWithWorkItems();

	setup.putAway("AP-2");
	setup.putAway("AP-3");
	setup.bringBack("AP-2");

	assert.deepEqual(setup.getArchivings(), [
		{ kind: "item-archived", actor: api, details: { item: "AP-2" } },
		{ kind: "item-archived", actor: api, details: { item: "AP-3" } },
		{ kind: "item-restored", actor: api, details: { item: "AP-2" } },
	]);
});

test("an archive and a bringing back by a session record the session", () => {
	const setup = recordWithWorkItems();

	setup.putAway("AP-4");
	setup.bringBack("AP-4");
	recordBySession(setup);

	assert.deepEqual(setup.getArchivings().slice(2), [
		{ kind: "item-archived", actor: sessionOne, details: { item: "AP-2" } },
		{ kind: "item-restored", actor: sessionOne, details: { item: "AP-2" } },
	]);
});

function recordBySession(setup: PortalRecord): void {
	setup.archive.archiveWorkItem("AP-2", sessionOne);
	setup.archive.restoreWorkItem("AP-2", sessionOne);
}

test("a started work item that no session holds is archived", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.begin({ item: "AP-3", session: 1 });

	setup.putAway("AP-2");

	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a work item that a session holds is not archived, by an API caller or by the session itself", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });

	assertRefused(setup, () => setup.putAway("AP-2"), HELD);
	assertRefused(
		setup,
		() => setup.archive.archiveWorkItem("AP-2", sessionOne),
		HELD,
	);
	assert.equal(setup.workItems.get("AP-2").status, "started");
});

test("a done work item is not archived", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.finish({ item: "AP-2", session: 1 });

	assertRefused(setup, () => setup.putAway("AP-2"), DONE);
	assert.equal(setup.workItems.get("AP-2").status, "done");
});

test("a work item whose claim lapsed with a dead session is archived", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.atMinute(31);

	setup.putAway("AP-2");

	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a dead session that comes back does not get an archived work item back", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.atMinute(31);
	setup.putAway("AP-2");

	const answer = setup.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-2", regained: false });
	assert.deepEqual(setup.claims.getHeld("AP"), []);
	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a work item that is archived already records nothing more", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");
	const eventsBefore = setup.countEvents();

	setup.putAway("AP-2");

	assert.equal(setup.countEvents(), eventsBefore);
	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a work item brought back is open when it was never claimed, and at the place it had", () => {
	const setup = recordWithWorkItems();
	const before = setup.workItems.get("AP-2");
	setup.putAway("AP-2");

	setup.bringBack("AP-2");

	assert.deepEqual(setup.workItems.get("AP-2"), before);
	assert.deepEqual(setup.getIds(), ["AP-1", "AP-2", "AP-3", "AP-4"]);
	assert.deepEqual(setup.getArchivedIds(), []);
});

test("a work item brought back is started when it was claimed before, and held by no session", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.begin({ item: "AP-3", session: 1 });
	setup.putAway("AP-2");

	setup.bringBack("AP-2");

	assert.equal(setup.workItems.get("AP-2").status, "started");
	assert.equal(setup.claims.isFree("AP-2"), true);
});

test("a work item brought back keeps what was done to it while it was archived", () => {
	const setup = recordWithWorkItems();
	setup.slices.create(
		{ project: "AP", title: "You see a thing", description: "" },
		api,
	);
	setup.epics.create(
		{ project: "AP", title: "What it is for", description: "" },
		api,
	);
	setup.putAway("AP-2");

	setup.workItems.edit({ item: "AP-2", title: "A new title" }, api);
	setup.notes.add({ item: "AP-2", text: "A remark." }, api);
	setup.workItems.place({ item: "AP-2", slice: 1 }, api);
	setup.workItems.placeInEpic({ item: "AP-2", epic: 1 }, api);
	assert.equal(setup.workItems.get("AP-2").status, "archived");
	setup.bringBack("AP-2");

	const restored = setup.workItems.get("AP-2");
	assert.equal(restored.title, "A new title");
	assert.equal(restored.slice, 1);
	assert.equal(restored.epic, 1);
	assert.equal(restored.status, "open");
	assert.equal(setup.notes.getAll("AP-2").length, 1);
});

test("a work item that is not archived is brought back by recording nothing, a done one too", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.finish({ item: "AP-2", session: 1 });
	const eventsBefore = setup.countEvents();

	setup.bringBack("AP-1");
	setup.bringBack("AP-2");

	assert.equal(setup.countEvents(), eventsBefore);
	assert.equal(setup.workItems.get("AP-1").status, "open");
	assert.equal(setup.workItems.get("AP-2").status, "done");
});

test("a work item can be archived again after it was brought back", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");
	setup.bringBack("AP-2");

	setup.putAway("AP-2");

	assert.equal(setup.workItems.get("AP-2").status, "archived");
	assert.equal(setup.getArchivings().length, 3);
});

test("a claim on an archived work item is refused, and changes nothing", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	assertRefused(
		setup,
		() => setup.claims.begin({ item: "AP-2", session: 1 }),
		ARCHIVED,
	);
	assert.deepEqual(setup.claims.getHeld("AP"), []);
});

test("a work item brought back can be claimed", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");
	setup.bringBack("AP-2");

	setup.claims.begin({ item: "AP-2", session: 1 });

	assert.equal(setup.workItems.get("AP-2").status, "started");
});

test("a handoff that marks an archived work item done is refused whole", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.begin({ item: "AP-3", session: 1 });
	setup.putAway("AP-2");

	assertRefused(
		setup,
		() =>
			setup.handoffs.record({
				project: "AP",
				session: 1,
				done: "- Nothing.",
				left: "- Nothing.",
				learned: "- Nothing.",
				itemsDone: [{ item: "AP-3" }, { item: "AP-2" }],
				itemsLeft: [],
			}),
		ARCHIVED,
	);
	assert.equal(setup.workItems.get("AP-3").status, "started");
	assert.equal(setup.sessions.get("AP", 1).state, "live");
});

test("a handoff leaves a note on an archived work item", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [{ item: "AP-2", text: "Not wanted any more." }],
	});

	assert.equal(setup.notes.getAll("AP-2").length, 1);
	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a work item created after one was archived gets a number that was never used", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-4");
	setup.putAway("AP-2");

	const created = createTask(setup, "AP");

	assert.equal(created, "AP-5");
	assert.deepEqual(setup.getIds(), ["AP-1", "AP-3", "AP-5"]);
});

test("an archived work item leaves the open work, and goes last in it when it is brought back", () => {
	const setup = recordWithWorkItems();
	setup.workItems.setOrder({ project: "AP", items: ["AP-3", "AP-4"] }, api);

	setup.putAway("AP-4");
	assert.deepEqual(setup.getOpenIds(), ["AP-3", "AP-1", "AP-2"]);

	setup.bringBack("AP-4");
	assert.deepEqual(setup.getOpenIds(), ["AP-3", "AP-1", "AP-2", "AP-4"]);
});

test("a work item brought back goes last in the open work, whatever order was set while it was archived", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-1");
	setup.workItems.setOrder({ project: "AP", items: ["AP-2"] }, api);
	assert.deepEqual(setup.getOpenIds(), ["AP-2", "AP-3", "AP-4"]);

	setup.bringBack("AP-1");
	assert.deepEqual(setup.getOpenIds(), ["AP-2", "AP-3", "AP-4", "AP-1"]);

	setup.putAway("AP-2");
	setup.workItems.setOrder({ project: "AP", items: ["AP-4"] }, api);
	setup.bringBack("AP-2");
	assert.deepEqual(setup.getOpenIds(), ["AP-4", "AP-3", "AP-1", "AP-2"]);
});

test("a work item created after one was brought back goes after it in the open work", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-1");
	setup.bringBack("AP-1");

	createTask(setup, "AP");

	assert.deepEqual(setup.getOpenIds(), [
		"AP-2",
		"AP-3",
		"AP-4",
		"AP-1",
		"AP-5",
	]);
	assert.deepEqual(setup.getIds(), ["AP-1", "AP-2", "AP-3", "AP-4", "AP-5"]);
});

test("an order of open work that names an archived work item is refused, under Not open", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	assertRefused(
		setup,
		() =>
			setup.workItems.setOrder({ project: "AP", items: ["AP-3", "AP-2"] }, api),
		"The order must name open work items of the project, each once. Not open: AP-2.",
	);
});

test("the briefing leaves an archived work item out of its open and its started items", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.claims.begin({ item: "AP-3", session: 1 });
	setup.putAway("AP-2");
	setup.putAway("AP-4");

	const briefing = setup.briefings.get("AP");

	assert.deepEqual(
		briefing.openItems.map((item) => item.id),
		["AP-1"],
	);
	assert.deepEqual(
		briefing.startedItems.map((item) => item.id),
		["AP-3"],
	);
	assert.equal(briefing.openItemsNotShown, 0);
});

test("a search does not find an archived work item, unless it asks for the archived", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");
	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "- A task was archived.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [],
		itemsLeft: [],
	});
	const found = (status?: "open" | "archived") =>
		setup.search
			.find({ project: "AP", text: "task", ...(status ? { status } : {}) })
			.matches.map((match) => ("item" in match ? match.item : "handoff"));

	assert.deepEqual(found(), ["AP-1", "AP-3", "AP-4", "handoff"]);
	assert.deepEqual(found("open"), ["AP-1", "AP-3", "AP-4"]);
	assert.deepEqual(found("archived"), ["AP-2"]);
	assert.deepEqual(
		setup.search
			.findWorkItems({ project: "AP", text: "task" })
			.map((workItem) => workItem.id),
		["AP-1", "AP-3", "AP-4"],
	);
});

test("a match of an archived work item has the status archived", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	const { matches } = setup.search.find({
		project: "AP",
		text: "task",
		status: "archived",
	});

	assert.deepEqual(matches, [
		{
			item: "AP-2",
			kind: "task",
			status: "archived",
			title: "A task",
			where: "title",
			line: "A task",
		},
	]);
});

test("a slice counts and lists the work items that are not archived, and reads its state from them", () => {
	const setup = recordWithWorkItems();
	setup.slices.create(
		{ project: "AP", title: "You see a thing", description: "" },
		api,
	);
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		setup.workItems.place({ item, slice: 1 }, api);
	}
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.claims.finish({ item: "AP-1", session: 1 });
	const standing = () =>
		setup.sliceStandings.getOf({ project: "AP", slice: 1 });
	assert.equal(standing().state, "under-way");

	setup.putAway("AP-2");
	setup.putAway("AP-3");

	assert.equal(standing().state, "to-be-checked");
	assert.deepEqual(standing().counts, { open: 0, started: 0, done: 1 });
	assert.deepEqual(
		standing().workItems.map((workItem) => workItem.id),
		["AP-1"],
	);

	setup.bringBack("AP-3");

	assert.equal(standing().state, "under-way");
	assert.deepEqual(standing().counts, { open: 1, started: 0, done: 1 });
});

test("a slice whose work items are all archived reads open, as one with none", () => {
	const setup = recordWithWorkItems();
	setup.slices.create(
		{ project: "AP", title: "You see a thing", description: "" },
		api,
	);
	setup.workItems.place({ item: "AP-1", slice: 1 }, api);
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.claims.begin({ item: "AP-4", session: 1 });

	setup.putAway("AP-1");

	const standing = setup.sliceStandings.getOf({ project: "AP", slice: 1 });
	assert.equal(standing.state, "open");
	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 0 });
	assert.deepEqual(standing.workItems, []);
});

test("an epic counts and lists the work items that are not archived, and reads its state from them", () => {
	const setup = recordWithWorkItems();
	setup.epics.create(
		{ project: "AP", title: "What it is for", description: "" },
		api,
	);
	for (const item of ["AP-1", "AP-2"]) {
		setup.workItems.placeInEpic({ item, epic: 1 }, api);
	}
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.claims.finish({ item: "AP-1", session: 1 });
	const standing = () => setup.epicStandings.getOf({ project: "AP", epic: 1 });
	assert.equal(standing().state, "under-way");

	setup.putAway("AP-2");

	assert.equal(standing().state, "all-done");
	assert.deepEqual(standing().counts, { open: 0, started: 0, done: 1 });
	assert.deepEqual(
		standing().workItems.map((workItem) => workItem.id),
		["AP-1"],
	);
});

test("an archived defect is not counted among the defects found, and is counted again when it is brought back", () => {
	const setup = recordWithWorkItems();
	const defect = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "A fault", description: "" },
		api,
	);
	assert.equal(setup.totals.getOfLastDays("AP", 1).defectsFound, 1);

	setup.putAway(defect);
	assert.equal(setup.totals.getOfLastDays("AP", 1).defectsFound, 0);

	setup.bringBack(defect);
	assert.equal(setup.totals.getOfLastDays("AP", 1).defectsFound, 1);
});

test("a work item's history has its archiving and its bringing back", () => {
	const setup = recordWithWorkItems();

	setup.putAway("AP-2");
	setup.bringBack("AP-2");

	assert.deepEqual(
		setup.workItems.getHistory("AP-2").map((event) => event.kind),
		["item-created", "item-archived", "item-restored"],
	);
	assert.equal(setup.workItems.getHistory("AP-1").length, 1);
});

test("the feed has the archiving and the bringing back, each with its work item and the session that did it", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-3");
	recordBySession(setup);

	const newest = setup.activityFeed
		.getOf("AP")
		.slice(0, 3)
		.map(({ at: _at, ...entry }) => entry);

	assert.deepEqual(newest, [
		{ what: "item-restored", item: "AP-2", itemTitle: "A task", session: 1 },
		{ what: "item-archived", item: "AP-2", itemTitle: "A task", session: 1 },
		{ what: "item-archived", item: "AP-3", itemTitle: "A task" },
	]);
});

test("archiving in one project changes nothing in another that has the same numbers", () => {
	const setup = recordWithWorkItems();

	setup.putAway("AP-2");

	assert.equal(setup.workItems.get("XY-2").status, "open");
	assert.deepEqual(
		setup.workItems.getAll("XY").map((workItem) => workItem.id),
		["XY-1", "XY-2"],
	);
	assert.deepEqual(setup.workItems.getArchived("XY"), []);
	assert.deepEqual(setup.getArchivings("XY"), []);

	setup.putAway("XY-1");

	assert.deepEqual(setup.getArchivedIds(), ["AP-2"]);
	assert.equal(setup.getArchivings("XY").length, 1);
});

test("a work item that does not exist is neither archived nor brought back", () => {
	const setup = recordWithWorkItems();

	assert.throws(() => setup.putAway("AP-9"), UnknownWorkItemError);
	assert.throws(() => setup.bringBack("AP-9"), UnknownWorkItemError);
	assert.deepEqual(setup.getArchivings(), []);
});

test("a dead session does not get its work item back when it was archived and brought back before the session returned", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.atMinute(31);
	setup.putAway("AP-2");
	setup.bringBack("AP-2");

	const answer = setup.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-2", regained: false });
	assert.deepEqual(setup.claims.getHeld("AP"), []);
	assert.equal(setup.workItems.get("AP-2").status, "started");
});

test("a dead session that comes back holds its work item again, so it cannot archive it", () => {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-2", session: 1 });
	setup.atMinute(31);

	const answer = setup.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-2", regained: true });
	assert.throws(() => setup.archive.archiveWorkItem("AP-2", sessionOne), {
		message: HELD,
	});
	assert.equal(setup.workItems.get("AP-2").status, "started");
});

test("a finding is not recorded on an archived work item, and one it has is still rejected and withdrawn", () => {
	const setup = recordWithWorkItems();
	const fault = { item: "AP-2", foundBy: "reviewer", countsAgainst: "main" };
	setup.findings.record({ ...fault, text: "A first fault." }, api);
	setup.findings.record({ ...fault, text: "A second fault." }, api);
	setup.putAway("AP-2");

	assertRefused(
		setup,
		() => setup.findings.record({ ...fault, text: "A third fault." }, api),
		ARCHIVED,
	);
	setup.findings.reject({ item: "AP-2", number: 1 }, api);
	setup.findings.withdraw({ item: "AP-2", number: 2 }, api);

	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a defect's cause may name an archived work item", () => {
	const setup = recordWithWorkItems();
	const defect = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "A fault", description: "" },
		api,
	);
	setup.putAway("AP-2");
	setup.claims.begin({ item: defect, session: 1 });

	setup.claims.finish({ item: defect, session: 1, cause: "AP-2" });

	assert.equal(setup.workItems.get(defect).cause, "AP-2");
	assert.equal(setup.workItems.get("AP-2").status, "archived");
});

test("a handoff that marks done an archived work item its session never claimed is refused as archived", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	assertRefused(
		setup,
		() =>
			setup.handoffs.record({
				project: "AP",
				session: 1,
				done: "- Nothing.",
				left: "- Nothing.",
				learned: "- Nothing.",
				itemsDone: [{ item: "AP-2" }],
				itemsLeft: [],
			}),
		ARCHIVED,
	);
});

test("the text filter keeps the archived work items alone when it asks for them", () => {
	const setup = recordWithWorkItems();
	setup.workItems.edit({ item: "AP-3", title: "A zebra" }, api);
	setup.putAway("AP-2");
	setup.putAway("AP-3");
	const kept = (text: string) =>
		setup.search
			.findWorkItems({ project: "AP", text, status: "archived" })
			.map((workItem) => workItem.id);

	assert.deepEqual(kept("task"), ["AP-2"]);
	assert.deepEqual(kept("a"), ["AP-2", "AP-3"]);
	assert.deepEqual(kept("giraffe"), []);
});

test("an epic whose work items are all archived reads open, as one with none", () => {
	const setup = recordWithWorkItems();
	setup.epics.create(
		{ project: "AP", title: "What it is for", description: "" },
		api,
	);
	setup.workItems.placeInEpic({ item: "AP-1", epic: 1 }, api);
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.claims.begin({ item: "AP-4", session: 1 });

	setup.putAway("AP-1");

	const standing = setup.epicStandings.getOf({ project: "AP", epic: 1 });
	assert.equal(standing.state, "open");
	assert.deepEqual(standing.counts, { open: 0, started: 0, done: 0 });
	assert.deepEqual(standing.workItems, []);
});

test("an archived work item's description and kind are edited, and its history and notes are read, while it is archived", () => {
	const setup = recordWithWorkItems();
	setup.putAway("AP-2");

	setup.workItems.edit(
		{ item: "AP-2", description: "A new description.", kind: "feature" },
		api,
	);
	setup.notes.add({ item: "AP-2", text: "A remark." }, api);

	const archived = setup.workItems.get("AP-2");
	assert.equal(archived.description, "A new description.");
	assert.equal(archived.kind, "feature");
	assert.equal(archived.status, "archived");
	assert.equal(setup.notes.getAll("AP-2").length, 1);
	assert.deepEqual(
		setup.workItems.getHistory("AP-2").map((event) => event.kind),
		["item-created", "item-archived", "item-edited", "note-added"],
	);
});

test("a handoff that marks a defect done takes an archived work item as its cause", () => {
	const setup = recordWithWorkItems();
	const defect = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "A fault", description: "" },
		api,
	);
	setup.putAway("AP-2");
	setup.claims.begin({ item: defect, session: 1 });

	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item: defect, cause: "AP-2" }],
		itemsLeft: [],
	});

	assert.equal(setup.workItems.get(defect).status, "done");
	assert.equal(setup.workItems.get(defect).cause, "AP-2");
});

test("a handoff that marks an archived defect done with no cause is refused as archived, not for the cause", () => {
	const setup = recordWithWorkItems();
	const defect = setup.workItems.create(
		{ project: "AP", kind: "defect", title: "A fault", description: "" },
		api,
	);
	setup.claims.begin({ item: defect, session: 1 });
	setup.claims.begin({ item: "AP-3", session: 1 });
	setup.putAway(defect);

	assertRefused(
		setup,
		() =>
			setup.handoffs.record({
				project: "AP",
				session: 1,
				done: "- Nothing.",
				left: "- Nothing.",
				learned: "- Nothing.",
				itemsDone: [{ item: defect }],
				itemsLeft: [],
			}),
		"Work item AP-5 is archived: restore it first.",
	);
});
