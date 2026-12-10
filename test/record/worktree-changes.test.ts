import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor, WorktreeChange } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { WorktreeChanges } from "../../src/record/worktree-changes.ts";
import { readingsOf } from "./readings-of.ts";

const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const MADE: WorktreeChange = {
	kind: "worktree-made",
	details: {
		name: "ui",
		branch: "ui",
		folder: "/home/me/agents-portal-ui",
		head: "abcdef1",
		steps: "ran",
		where: "terminal",
	},
};

function recordWithTwoProjects() {
	const now = Temporal.Instant.from("2026-12-09T12:00:00Z");
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	return { log, changes: new WorktreeChanges(log, projects) };
}

function worktreeEventsOf(log: EventLog, project: string) {
	return log
		.getEvents(project)
		.filter((event) => event.kind.startsWith("worktree-"));
}

test("a change of a worktree adds its event, with its details, by whoever did it", () => {
	const { log, changes } = recordWithTwoProjects();

	changes.record("AP", MADE, sessionOne);

	const [made] = worktreeEventsOf(log, "AP");
	assert.deepEqual(
		[made?.kind, made?.details, made?.actor],
		[MADE.kind, MADE.details, sessionOne],
	);
});

test("the same change twice is two events: the portal keeps no list of worktrees", () => {
	const { log, changes } = recordWithTwoProjects();

	changes.record("AP", MADE, api);
	changes.record("AP", MADE, api);

	assert.equal(worktreeEventsOf(log, "AP").length, 2);
});

test("a change is recorded in its own project alone", () => {
	const { log, changes } = recordWithTwoProjects();

	changes.record("XY", MADE, api);

	assert.deepEqual(
		[worktreeEventsOf(log, "XY").length, worktreeEventsOf(log, "AP").length],
		[1, 0],
	);
});

test("an unknown project is refused, and nothing is added", () => {
	const { log, changes } = recordWithTwoProjects();
	const before = log.getAllEvents().length;

	assert.throws(() => changes.record("ZZ", MADE, api), UnknownProjectError);
	assert.equal(log.getAllEvents().length, before);
});
