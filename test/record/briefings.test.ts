import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Briefings } from "../../src/record/briefings.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const session: Actor = { kind: "session", session: 7 };

type Setup = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly briefings: Briefings;
};

function recordWithTwoProjects(): Setup {
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => noon });
	const projects = new Projects(log);
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	const workItems = new WorkItems(log, projects);
	return { log, workItems, briefings: new Briefings(workItems) };
}

function createItems(workItems: WorkItems, count: number): string[] {
	return Array.from({ length: count }, (_, index) =>
		workItems.create(
			{
				project: "AP",
				kind: "task",
				title: `Task ${index + 1}`,
				description: "Not shown in a briefing.",
			},
			api,
		),
	);
}

function claim(log: EventLog, item: string): void {
	log.add({
		project: "AP",
		actor: session,
		kind: "item-claimed",
		details: { item },
	});
}

function finish(log: EventLog, item: string): void {
	log.add({
		project: "AP",
		actor: session,
		kind: "item-finished",
		details: { item },
	});
}

function idsOf(items: readonly { readonly id: string }[]): string[] {
	return items.map((item) => item.id);
}

test("a new project's briefing is empty", () => {
	const { briefings } = recordWithTwoProjects();

	assert.deepEqual(briefings.get("AP"), {
		startedItems: [],
		openItems: [],
		openItemsNotShown: 0,
	});
});

test("an open item is shown with its id, kind and title, and nothing more", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	workItems.create(
		{
			project: "AP",
			kind: "feature",
			title: "Notes on items",
			description: "Fetched with a separate call, when the agent needs it.",
		},
		api,
	);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(openItems, [
		{ id: "AP-1", kind: "feature", title: "Notes on items" },
	]);
});

test("a started item is shown with its id, kind and title, and nothing more", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");

	const { startedItems } = briefings.get("AP");

	assert.deepEqual(startedItems, [
		{ id: "AP-1", kind: "task", title: "Task 1" },
	]);
});

test("a started item is not shown among the open items", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 2);
	claim(log, "AP-1");

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), ["AP-2"]);
});

test("a done item is shown in neither list", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);
	claim(log, "AP-1");
	finish(log, "AP-1");

	const { startedItems, openItems } = briefings.get("AP");

	assert.deepEqual([startedItems, openItems], [[], []]);
});

test("the open items are shown in the order they were created", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 3);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), ["AP-1", "AP-2", "AP-3"]);
});

test("only the first ten open items are shown", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	const created = createItems(workItems, 12);

	const { openItems } = briefings.get("AP");

	assert.deepEqual(idsOf(openItems), created.slice(0, 10));
});

test("the open items that are not shown are counted", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 12);

	const { openItemsNotShown } = briefings.get("AP");

	assert.equal(openItemsNotShown, 2);
});

test("every started item is shown, however many there are", () => {
	const { log, workItems, briefings } = recordWithTwoProjects();
	const created = createItems(workItems, 12);
	for (const item of created) {
		claim(log, item);
	}

	const { startedItems } = briefings.get("AP");

	assert.deepEqual(idsOf(startedItems), created);
});

test("a briefing leaves out the items of other projects", () => {
	const { workItems, briefings } = recordWithTwoProjects();
	createItems(workItems, 1);

	assert.deepEqual(briefings.get("XY"), {
		startedItems: [],
		openItems: [],
		openItemsNotShown: 0,
	});
});

test("the briefing of a project that does not exist is refused", () => {
	const { briefings } = recordWithTwoProjects();

	assert.throws(() => briefings.get("ZZ"), UnknownProjectError);
});
