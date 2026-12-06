import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { OpenWorkOrderDoesNotFitError } from "../../src/record/open-work-order-does-not-fit-error.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = PortalRecord & {
	// The ids of the open work items of a project, in their order.
	readonly getOrder: (project?: string) => readonly string[];
	// The actor and the details of every order-set event of a project, oldest
	// first.
	readonly getOrdersSet: (project?: string) => readonly object[];
	// Puts the work items first in the open work of the project AP, as an API
	// caller.
	readonly putFirst: (...items: string[]) => void;
	// Session 1 claims the work item.
	readonly start: (item: string) => void;
	// Session 1 claims the work item and finishes it.
	readonly finish: (item: string) => void;
	// The refusal's line when the work items are put first in the project AP.
	// Fails when the order is not refused, or when it changed something.
	readonly getRefusal: (...items: string[]) => string;
};

// The project AP has the tasks AP-1 to AP-4 and the session 1. The project XY
// has the tasks XY-1 and XY-2. Every event is of one moment, so no order here
// comes from a time.
function recordWithOpenWork(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "AP", "AP", "XY", "XY"]) {
		createTask(record, project);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	const getOrder = (project = "AP") =>
		record.workItems.getOpen(project).map((workItem) => workItem.id);
	const getOrdersSet = (project = "AP") =>
		record.log.getEvents(project).flatMap(orderSetOf);
	const putFirst = (...items: string[]) =>
		record.workItems.setOrder({ project: "AP", items }, api);
	return {
		...record,
		getOrder,
		getOrdersSet,
		putFirst,
		start: (item) => {
			record.claims.begin({ item, session: 1 });
		},
		finish: (item) => {
			record.claims.begin({ item, session: 1 });
			record.claims.finish({ item, session: 1 });
		},
		getRefusal: (...items) => {
			const orderBefore = getOrder();
			const eventsBefore = record.log.getEvents("AP").length;
			let line = "";
			assert.throws(
				() => putFirst(...items),
				(error) => {
					assert.ok(error instanceof OpenWorkOrderDoesNotFitError);
					line = error.message;
					return true;
				},
			);
			assert.deepEqual(getOrder(), orderBefore);
			assert.equal(record.log.getEvents("AP").length, eventsBefore);
			return line;
		},
	};
}

function createTask(record: PortalRecord, project: string): string {
	return record.workItems.create(
		{ project, kind: "task", title: "A task", description: "" },
		api,
	);
}

// The newest entry of the project AP's feed, without its time.
function newestInFeed(setup: Setup): object {
	const [newest] = setup.activityFeed.getOf("AP");
	assert.ok(newest);
	const { at: _at, ...entry } = newest;
	return entry;
}

// The project AP gets slices, numbered from 1.
function createSlices(record: PortalRecord, count: number): void {
	for (let created = 0; created < count; created++) {
		record.slices.create(
			{ project: "AP", title: "You see a thing", description: "" },
			api,
		);
	}
}

function orderSetOf(event: RecordedEvent): object[] {
	return event.kind === "order-set"
		? [{ actor: event.actor, details: event.details }]
		: [];
}

test("until an order is set, the open work is in the order the work items were created", () => {
	const setup = recordWithOpenWork();

	assert.deepEqual(setup.getOrder(), ["AP-1", "AP-2", "AP-3", "AP-4"]);
	assert.deepEqual(setup.getOrdersSet(), []);
});

test("the open work is read as whole work items", () => {
	const setup = recordWithOpenWork();

	assert.deepEqual(
		setup.workItems.getOpen("AP")[0],
		setup.workItems.get("AP-1"),
	);
});

test("a work item put first is the first of the open work, and the others keep their order", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-3");

	assert.deepEqual(setup.getOrder(), ["AP-3", "AP-1", "AP-2", "AP-4"]);
});

test("several work items put first go first in the order given", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-4", "AP-2");

	assert.deepEqual(setup.getOrder(), ["AP-4", "AP-2", "AP-1", "AP-3"]);
});

test("an order that names every open work item is the order of the open work", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-4", "AP-3", "AP-2", "AP-1");

	assert.deepEqual(setup.getOrder(), ["AP-4", "AP-3", "AP-2", "AP-1"]);
});

test("setting the order records the ids in the order given, and the API caller who did it", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-4", "AP-2");

	assert.deepEqual(setup.getOrdersSet(), [
		{ actor: api, details: { items: ["AP-4", "AP-2"] } },
	]);
});

test("an order set by a session records the session", () => {
	const setup = recordWithOpenWork();

	setup.workItems.setOrder({ project: "AP", items: ["AP-2"] }, sessionOne);

	assert.deepEqual(setup.getOrdersSet(), [
		{ actor: sessionOne, details: { items: ["AP-2"] } },
	]);
});

test("the work items not named follow in the order an earlier order gave them", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3");

	setup.putFirst("AP-4");

	assert.deepEqual(setup.getOrder(), ["AP-4", "AP-3", "AP-1", "AP-2"]);
	assert.equal(setup.getOrdersSet().length, 2);
});

test("a work item keeps its title, its kind and its status when the order changes", () => {
	const setup = recordWithOpenWork();
	const before = setup.workItems.get("AP-3");

	setup.putFirst("AP-3");

	assert.deepEqual(setup.workItems.get("AP-3"), before);
});

test("a work item created after an order was set goes last", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3");

	const created = createTask(setup, "AP");

	assert.equal(created, "AP-5");
	assert.deepEqual(setup.getOrder(), ["AP-3", "AP-1", "AP-2", "AP-4", "AP-5"]);
});

test("a claimed work item leaves the open work, and the others keep their order", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3", "AP-4");

	setup.start("AP-3");

	assert.deepEqual(setup.getOrder(), ["AP-4", "AP-1", "AP-2"]);
});

test("a done work item is not in the open work", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-4");

	setup.finish("AP-4");

	assert.deepEqual(setup.getOrder(), ["AP-1", "AP-2", "AP-3"]);
});

test("an order set after a work item left the open work puts its work items first of those left", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3", "AP-4");
	setup.start("AP-3");

	setup.putFirst("AP-2");

	assert.deepEqual(setup.getOrder(), ["AP-2", "AP-4", "AP-1"]);
});

test("an order that names the first open work item alone records nothing", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-1");

	assert.deepEqual(setup.getOrdersSet(), []);
	assert.deepEqual(setup.getOrder(), ["AP-1", "AP-2", "AP-3", "AP-4"]);
});

test("an order that names the first open work items in the order they have records nothing", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3");

	setup.putFirst("AP-3", "AP-1");

	assert.equal(setup.getOrdersSet().length, 1);
	assert.deepEqual(setup.getOrder(), ["AP-3", "AP-1", "AP-2", "AP-4"]);
});

test("an order that names every open work item in the order they have records nothing", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-1", "AP-2", "AP-3", "AP-4");

	assert.deepEqual(setup.getOrdersSet(), []);
});

test("the empty order records nothing", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3");

	setup.putFirst();

	assert.equal(setup.getOrdersSet().length, 1);
	assert.deepEqual(setup.getOrder(), ["AP-3", "AP-1", "AP-2", "AP-4"]);
});

test("the empty order fits a project with no open work, and records nothing", () => {
	const setup = recordWithOpenWork();
	setup.projects.create({ key: "NEW", name: "A new project" }, api);

	setup.workItems.setOrder({ project: "NEW", items: [] }, api);

	assert.deepEqual(setup.getOrder("NEW"), []);
	assert.deepEqual(setup.getOrdersSet("NEW"), []);
});

test("an order that names the second open work item alone is recorded", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-2");

	assert.equal(setup.getOrdersSet().length, 1);
	assert.deepEqual(setup.getOrder(), ["AP-2", "AP-1", "AP-3", "AP-4"]);
});

test("an order that names the first two open work items the other way round is recorded", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-2", "AP-1");

	assert.equal(setup.getOrdersSet().length, 1);
	assert.deepEqual(setup.getOrder(), ["AP-2", "AP-1", "AP-3", "AP-4"]);
});

test("an order that names the first of the open work left, after the first was claimed, records nothing", () => {
	const setup = recordWithOpenWork();
	setup.start("AP-1");

	setup.putFirst("AP-2");

	assert.deepEqual(setup.getOrdersSet(), []);
	assert.deepEqual(setup.getOrder(), ["AP-2", "AP-3", "AP-4"]);
});

test("an order that names a work item twice is refused, and changes nothing", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("AP-2", "AP-3", "AP-2"),
		"The order must name open work items of the project, each once. Named twice: AP-2.",
	);
});

test("an order that names a started work item is refused, and changes nothing", () => {
	const setup = recordWithOpenWork();
	setup.start("AP-2");

	assert.equal(
		setup.getRefusal("AP-3", "AP-2"),
		"The order must name open work items of the project, each once. Not open: AP-2.",
	);
});

test("an order that names a done work item is refused, and changes nothing", () => {
	const setup = recordWithOpenWork();
	setup.finish("AP-2");

	assert.equal(
		setup.getRefusal("AP-2"),
		"The order must name open work items of the project, each once. Not open: AP-2.",
	);
});

test("an order that names a work item the project does not have is refused, and changes nothing", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("AP-1", "AP-9"),
		"The order must name open work items of the project, each once. Not a work item: AP-9.",
	);
});

test("an order that names a work item of another project is refused, and changes nothing in either", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("XY-1"),
		"The order must name open work items of the project, each once. Not a work item: XY-1.",
	);
	assert.deepEqual(setup.getOrder("XY"), ["XY-1", "XY-2"]);
	assert.deepEqual(setup.getOrdersSet("XY"), []);
});

test("an order that names a work item in other letters is refused: an id is exact", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("ap-2", " AP-3"),
		"The order must name open work items of the project, each once. Not a work item: ap-2,  AP-3.",
	);
});

test("a refused order names every id that does not fit, of all three sorts, in the order first named", () => {
	const setup = recordWithOpenWork();
	setup.start("AP-3");
	setup.finish("AP-4");

	assert.equal(
		setup.getRefusal(
			"AP-9",
			"AP-2",
			"AP-4",
			"AP-1",
			"AP-2",
			"XY-1",
			"AP-3",
			"AP-1",
			"AP-2",
		),
		"The order must name open work items of the project, each once. Named twice: AP-2, AP-1. Not open: AP-4, AP-3. Not a work item: AP-9, XY-1.",
	);
});

test("a refused order names a work item that is not open under that sort alone, however often it is named", () => {
	const setup = recordWithOpenWork();
	setup.start("AP-3");

	assert.equal(
		setup.getRefusal("AP-3", "AP-1", "AP-3"),
		"The order must name open work items of the project, each once. Not open: AP-3.",
	);
});

test("a refused order names a done work item under that sort alone, however often it is named", () => {
	const setup = recordWithOpenWork();
	setup.finish("AP-4");

	assert.equal(
		setup.getRefusal("AP-4", "AP-4"),
		"The order must name open work items of the project, each once. Not open: AP-4.",
	);
});

test("an order that names the first open work item twice is refused, and not taken as one that changes nothing", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("AP-1", "AP-1"),
		"The order must name open work items of the project, each once. Named twice: AP-1.",
	);
});

test("an order that names the first open work items in their order and one of them again is refused", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("AP-1", "AP-2", "AP-1"),
		"The order must name open work items of the project, each once. Named twice: AP-1.",
	);
});

test("a refused order names an id that is no work item under that sort alone, however often it is named", () => {
	const setup = recordWithOpenWork();

	assert.equal(
		setup.getRefusal("AP-9", "AP-9", "AP-1"),
		"The order must name open work items of the project, each once. Not a work item: AP-9.",
	);
});

test("the order of a project that does not exist cannot be set or read", () => {
	const setup = recordWithOpenWork();

	assert.throws(
		() => setup.workItems.setOrder({ project: "NO", items: [] }, api),
		UnknownProjectError,
	);
	assert.throws(
		() => setup.workItems.setOrder({ project: "NO", items: ["NO-1"] }, api),
		UnknownProjectError,
	);
	assert.throws(() => setup.workItems.getOpen("NO"), UnknownProjectError);
});

test("an order set in one project changes nothing in another that has the same numbers", () => {
	const setup = recordWithOpenWork();

	setup.workItems.setOrder({ project: "XY", items: ["XY-2"] }, api);

	assert.deepEqual(setup.getOrder("XY"), ["XY-2", "XY-1"]);
	assert.deepEqual(setup.getOrder(), ["AP-1", "AP-2", "AP-3", "AP-4"]);
	assert.deepEqual(setup.getOrdersSet(), []);
	assert.deepEqual(setup.getOrdersSet("XY"), [
		{ actor: api, details: { items: ["XY-2"] } },
	]);
});

test("the open work is one list in the order set, whatever slices its work items are in", () => {
	const setup = recordWithOpenWork();
	createSlices(setup, 2);
	setup.workItems.place({ item: "AP-2", slice: 1 }, api);
	setup.workItems.place({ item: "AP-4", slice: 2 }, api);

	setup.putFirst("AP-3");

	assert.deepEqual(setup.getOrder(), ["AP-3", "AP-1", "AP-2", "AP-4"]);
	assert.deepEqual(
		setup.briefings.get("AP").openItems.map((item) => item.id),
		["AP-3", "AP-1", "AP-2", "AP-4"],
	);
});

test("an order of the slices changes nothing in the order of the open work", () => {
	const setup = recordWithOpenWork();
	createSlices(setup, 2);
	setup.workItems.place({ item: "AP-1", slice: 1 }, api);
	setup.workItems.place({ item: "AP-2", slice: 2 }, api);

	setup.slices.setOrder({ project: "AP", slices: [2, 1] }, api);

	assert.deepEqual(setup.getOrder(), ["AP-1", "AP-2", "AP-3", "AP-4"]);
});

test("a work item placed in a slice, moved to another or taken out keeps its place in the order", () => {
	const setup = recordWithOpenWork();
	createSlices(setup, 2);
	setup.putFirst("AP-4", "AP-2");
	const order = ["AP-4", "AP-2", "AP-1", "AP-3"];

	setup.workItems.place({ item: "AP-2", slice: 2 }, api);
	assert.deepEqual(setup.getOrder(), order);

	setup.workItems.place({ item: "AP-2", slice: 1 }, api);
	assert.deepEqual(setup.getOrder(), order);

	setup.workItems.takeOutOfSlice("AP-2", api);
	assert.deepEqual(setup.getOrder(), order);
});

test("the setting of the order is in no work item's history", () => {
	const setup = recordWithOpenWork();
	const before = setup.workItems.getHistory("AP-3");

	setup.putFirst("AP-3", "AP-2");

	assert.deepEqual(setup.workItems.getHistory("AP-3"), before);
	assert.equal(setup.workItems.getHistory("AP-2").length, 1);
});

test("the briefing shows the open work in the order set", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-4", "AP-2");

	assert.deepEqual(
		setup.briefings.get("AP").openItems.map((item) => item.id),
		["AP-4", "AP-2", "AP-1", "AP-3"],
	);
});

test("the briefing shows the first ten of the open work in the order set, and counts the rest", () => {
	const setup = recordWithOpenWork();
	for (let created = 5; created <= 12; created++) {
		createTask(setup, "AP");
	}

	setup.putFirst("AP-12", "AP-11");

	const briefing = setup.briefings.get("AP");
	assert.deepEqual(
		briefing.openItems.map((item) => item.id),
		[
			"AP-12",
			"AP-11",
			"AP-1",
			"AP-2",
			"AP-3",
			"AP-4",
			"AP-5",
			"AP-6",
			"AP-7",
			"AP-8",
		],
	);
	assert.equal(briefing.openItemsNotShown, 2);
});

test("the briefing's started work items stay in the order they were created", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-4", "AP-3");

	setup.start("AP-3");
	setup.start("AP-4");
	setup.start("AP-1");

	assert.deepEqual(
		setup.briefings.get("AP").startedItems.map((item) => item.id),
		["AP-1", "AP-3", "AP-4"],
	);
});

test("every work item of the project is still read in the order created, whatever the order of the open work", () => {
	const setup = recordWithOpenWork();

	setup.putFirst("AP-4", "AP-2");

	assert.deepEqual(
		setup.workItems.getAll("AP").map((workItem) => workItem.id),
		["AP-1", "AP-2", "AP-3", "AP-4"],
	);
});

test("the feed has the order set, with its work items and the session that set it", () => {
	const setup = recordWithOpenWork();
	setup.workItems.setOrder(
		{ project: "AP", items: ["AP-4", "AP-2"] },
		sessionOne,
	);

	assert.deepEqual(newestInFeed(setup), {
		what: "order-set",
		session: 1,
		items: ["AP-4", "AP-2"],
	});
});

test("the feed's entry of an order set by an API caller has no session", () => {
	const setup = recordWithOpenWork();
	setup.putFirst("AP-3");

	assert.deepEqual(newestInFeed(setup), {
		what: "order-set",
		items: ["AP-3"],
	});
});
