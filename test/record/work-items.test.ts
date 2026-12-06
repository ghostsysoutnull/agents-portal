import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const session: Actor = { kind: "session", session: 7 };

const notes = {
	project: "AP",
	kind: "feature",
	title: "Notes on items",
	description: "A remark on a work item, with who wrote it and when.",
} as const;

const claims = {
	project: "AP",
	kind: "task",
	title: "Claims",
	description: "One at a time, refused when held.",
} as const;

type Setup = { readonly log: EventLog; readonly workItems: WorkItems };

function recordWithTwoProjects(): Setup {
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => noon });
	const projects = new Projects(log, readingsOf(log));
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	return { log, workItems: new WorkItems(log, projects, readingsOf(log)) };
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

test("a created work item is read back with its kind, title and description", () => {
	const { workItems } = recordWithTwoProjects();

	const id = workItems.create(notes, api);

	const { kind, title, description } = workItems.get(id);
	assert.deepEqual(
		{ kind, title, description },
		{
			kind: "feature",
			title: "Notes on items",
			description: "A remark on a work item, with who wrote it and when.",
		},
	);
});

test("a work item's id is its project's key and a number counted from 1", () => {
	const { workItems } = recordWithTwoProjects();

	const ids = [workItems.create(notes, api), workItems.create(claims, api)];

	assert.deepEqual(ids, ["AP-1", "AP-2"]);
});

test("each project counts its own work items", () => {
	const { workItems } = recordWithTwoProjects();
	workItems.create(notes, api);

	const id = workItems.create({ ...claims, project: "XY" }, api);

	assert.equal(id, "XY-1");
});

test("a work item is read back with the id it was given", () => {
	const { workItems } = recordWithTwoProjects();
	workItems.create(notes, api);

	const id = workItems.create(claims, api);

	assert.equal(workItems.get(id).id, "AP-2");
});

test("a new work item is open", () => {
	const { workItems } = recordWithTwoProjects();

	const id = workItems.create(notes, api);

	assert.equal(workItems.get(id).status, "open");
});

test("a work item that was claimed is started", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);

	claim(log, id);

	assert.equal(workItems.get(id).status, "started");
});

test("a work item that was finished is done", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	claim(log, id);

	finish(log, id);

	assert.equal(workItems.get(id).status, "done");
});

test("a done work item that is claimed again stays done", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	claim(log, id);
	finish(log, id);

	claim(log, id);

	assert.equal(workItems.get(id).status, "done");
});

test("a claim on one work item leaves the others open", () => {
	const { log, workItems } = recordWithTwoProjects();
	const claimed = workItems.create(notes, api);
	const other = workItems.create(claims, api);

	claim(log, claimed);

	assert.equal(workItems.get(other).status, "open");
});

test("a project's work items are listed in the order they were created", () => {
	const { log, workItems } = recordWithTwoProjects();
	workItems.create(notes, api);
	workItems.create(claims, api);
	claim(log, "AP-2");

	const listed = workItems.getAll("AP");

	assert.deepEqual(listed, [
		{ id: "AP-1", ...withoutProject(notes), status: "open" },
		{ id: "AP-2", ...withoutProject(claims), status: "started" },
	]);
});

test("a project's work items leave out those of other projects", () => {
	const { workItems } = recordWithTwoProjects();
	workItems.create(notes, api);
	workItems.create({ ...claims, project: "XY" }, api);

	const ids = workItems.getAll("AP").map((workItem) => workItem.id);

	assert.deepEqual(ids, ["AP-1"]);
});

test("a project with no work items has an empty list of them", () => {
	const { workItems } = recordWithTwoProjects();

	assert.deepEqual(workItems.getAll("AP"), []);
});

test("creating a work item adds one item-created event, by who created it", () => {
	const { log, workItems } = recordWithTwoProjects();

	workItems.create(notes, session);

	const added = log
		.getEvents("AP")
		.filter((event) => event.kind === "item-created")
		.map(({ actor, details }) => ({ actor, details }));
	assert.deepEqual(added, [
		{
			actor: session,
			details: { item: "AP-1", ...withoutProject(notes) },
		},
	]);
});

test("a work item in a project that does not exist is refused", () => {
	const { workItems } = recordWithTwoProjects();

	const create = () => workItems.create({ ...notes, project: "ZZ" }, api);

	assert.throws(create, UnknownProjectError);
});

test("listing the work items of a project that does not exist is refused", () => {
	const { workItems } = recordWithTwoProjects();

	assert.throws(() => workItems.getAll("ZZ"), UnknownProjectError);
});

test("getting a work item that does not exist is refused", () => {
	const { workItems } = recordWithTwoProjects();
	workItems.create(notes, api);

	assert.throws(() => workItems.get("AP-2"), UnknownWorkItemError);
});

test("a second WorkItems on the same log reads what the first one created", () => {
	const { log, workItems } = recordWithTwoProjects();
	workItems.create(notes, api);

	const second = new WorkItems(
		log,
		new Projects(log, readingsOf(log)),
		readingsOf(log),
	);

	assert.equal(second.get("AP-1").title, "Notes on items");
});

test("a defect is read back with the work item recorded as its cause", () => {
	const { log, workItems } = recordWithTwoProjects();
	workItems.create(notes, api);
	const defect = workItems.create({ ...claims, kind: "defect" }, api);

	recordCause(log, defect, "AP-1");

	assert.equal(workItems.get(defect).cause, "AP-1");
});

test("a defect with no cause recorded has none", () => {
	const { workItems } = recordWithTwoProjects();

	const defect = workItems.create({ ...claims, kind: "defect" }, api);

	assert.equal("cause" in workItems.get(defect), false);
});

test("a cause recorded again replaces the one before", () => {
	const { log, workItems } = recordWithTwoProjects();
	workItems.create(notes, api);
	workItems.create(notes, api);
	const defect = workItems.create({ ...claims, kind: "defect" }, api);
	recordCause(log, defect, "AP-1");

	recordCause(log, defect, "AP-2");

	assert.equal(workItems.get(defect).cause, "AP-2");
});

function recordCause(log: EventLog, item: string, cause: string): void {
	log.add({
		project: "AP",
		actor: session,
		kind: "cause-recorded",
		details: { item, cause },
	});
}

function withoutProject(workItem: typeof notes | typeof claims) {
	const { project: _project, ...rest } = workItem;
	return rest;
}

test("a work item's history is the events that name it, oldest first", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	claim(log, id);
	finish(log, id);

	const history = workItems.getHistory(id);

	assert.deepEqual(
		history.map((event) => event.kind),
		["item-created", "item-claimed", "item-finished"],
	);
});

test("a work item's history leaves out the events of other work items", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	const other = workItems.create(claims, api);
	claim(log, other);

	const history = workItems.getHistory(id);

	assert.deepEqual(
		history.map((event) => event.kind),
		["item-created"],
	);
});

test("a work item's history leaves out the events that name no work item", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	log.add({
		project: "AP",
		actor: session,
		kind: "session-seen",
		details: {},
	});

	const history = workItems.getHistory(id);

	assert.deepEqual(
		history.map((event) => event.kind),
		["item-created"],
	);
});

test("a work item's history has the event that names it as the cause of a defect", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	const defect = workItems.create({ ...claims, kind: "defect" }, api);
	recordCause(log, defect, id);

	const history = workItems.getHistory(id);

	assert.deepEqual(
		history.map((event) => event.kind),
		["item-created", "cause-recorded"],
	);
});

test("an event in a work item's history keeps who did it and when", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	claim(log, id);

	const claimed = workItems.getHistory(id)[1];

	assert.deepEqual(claimed?.actor, session);
	assert.equal(claimed?.at.toString(), noon.toString());
});

test("the history of a work item that does not exist is refused", () => {
	const { workItems } = recordWithTwoProjects();

	assert.throws(() => workItems.getHistory("AP-1"), UnknownWorkItemError);
});

test("the defects a work item caused are the defects with it as their cause", () => {
	const { log, workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	const first = workItems.create({ ...claims, kind: "defect" }, api);
	const second = workItems.create({ ...claims, kind: "defect" }, api);
	recordCause(log, first, id);
	recordCause(log, second, id);

	const caused = workItems.getCausedBy(id);

	assert.deepEqual(
		caused.map((defect) => defect.id),
		[first, second],
	);
});

test("a work item that caused no defect has an empty list of them", () => {
	const { workItems } = recordWithTwoProjects();
	const id = workItems.create(notes, api);
	workItems.create({ ...claims, kind: "defect" }, api);

	assert.deepEqual(workItems.getCausedBy(id), []);
});

test("a defect whose cause was corrected is no longer caused by the first one", () => {
	const { log, workItems } = recordWithTwoProjects();
	const first = workItems.create(notes, api);
	const second = workItems.create(notes, api);
	const defect = workItems.create({ ...claims, kind: "defect" }, api);
	recordCause(log, defect, first);

	recordCause(log, defect, second);

	assert.deepEqual(workItems.getCausedBy(first), []);
});

test("the defects caused by a work item that does not exist are refused", () => {
	const { workItems } = recordWithTwoProjects();

	assert.throws(() => workItems.getCausedBy("AP-1"), UnknownWorkItemError);
});
