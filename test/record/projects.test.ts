import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { ProjectKeyTakenError } from "../../src/record/project-key-taken-error.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { readingsOf } from "./readings-of.ts";

function projectsOver(log: EventLog): Projects {
	return new Projects(log, readingsOf(log));
}

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const agentsPortal = { key: "AP", name: "Agents Portal" };
const another = { key: "XY", name: "Another project" };

function emptyLog(): EventLog {
	return new EventLog(new DatabaseSync(":memory:"), { now: () => noon });
}

test("a created project is read back with its key and its name", () => {
	const projects = projectsOver(emptyLog());

	projects.create(agentsPortal, api);

	assert.deepEqual(projects.get("AP"), agentsPortal);
});

test("projects are listed in the order they were created", () => {
	const projects = projectsOver(emptyLog());

	projects.create(another, api);
	projects.create(agentsPortal, api);

	assert.deepEqual(projects.getAll(), [another, agentsPortal]);
});

test("with no project created the list of projects is empty", () => {
	const projects = projectsOver(emptyLog());

	assert.deepEqual(projects.getAll(), []);
});

test("creating a project adds one project-created event, by who created it", () => {
	const log = emptyLog();

	projectsOver(log).create(agentsPortal, api);

	const added = log
		.getEvents("AP")
		.map(({ actor, kind, details }) => ({ actor, kind, details }));
	assert.deepEqual(added, [
		{
			actor: api,
			kind: "project-created",
			details: { name: "Agents Portal" },
		},
	]);
});

test("a project whose key is taken is refused", () => {
	const projects = projectsOver(emptyLog());
	projects.create(agentsPortal, api);

	const createAgain = () =>
		projects.create({ key: "AP", name: "A second one" }, api);

	assert.throws(createAgain, ProjectKeyTakenError);
});

test("a refused project leaves the first one as it was", () => {
	const projects = projectsOver(emptyLog());
	projects.create(agentsPortal, api);

	assert.throws(() =>
		projects.create({ key: "AP", name: "A second one" }, api),
	);

	assert.deepEqual(projects.getAll(), [agentsPortal]);
});

test("getting a project that does not exist is refused", () => {
	const projects = projectsOver(emptyLog());

	assert.throws(() => projects.get("AP"), UnknownProjectError);
});

test("a second Projects on the same log reads what the first one created", () => {
	const log = emptyLog();
	projectsOver(log).create(agentsPortal, api);

	const second = projectsOver(log);

	assert.deepEqual(second.getAll(), [agentsPortal]);
});
