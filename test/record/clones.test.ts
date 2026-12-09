import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Clones } from "../../src/record/clones.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { readingsOf } from "./readings-of.ts";

const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

type Setup = {
	readonly log: EventLog;
	readonly clones: Clones;
};

function recordWithTwoProjects(): Setup {
	const now = Temporal.Instant.from("2026-12-08T12:00:00Z");
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	return { log, clones: new Clones(log, projects) };
}

function locatedEvents(log: EventLog, project: string) {
	return log
		.getEvents(project)
		.filter((event) => event.kind === "clone-located");
}

test("a project whose clone was never located has none", () => {
	const { clones } = recordWithTwoProjects();

	assert.equal(clones.get("AP"), undefined);
});

test("a clone located is the project's clone, with its folder", () => {
	const { clones } = recordWithTwoProjects();

	clones.locate("AP", "/home/me/agents-portal", api);

	assert.equal(clones.get("AP")?.folder, "/home/me/agents-portal");
});

test("locating a clone adds clone-located with the folder, by whoever located it", () => {
	const { log, clones } = recordWithTwoProjects();

	clones.locate("AP", "/home/me/agents-portal", sessionOne);

	const events = locatedEvents(log, "AP");
	assert.equal(events.length, 1);
	assert.deepEqual(events[0]?.details, { folder: "/home/me/agents-portal" });
	assert.deepEqual(events[0]?.actor, sessionOne);
});

test("the folder the project has already adds no event", () => {
	const { log, clones } = recordWithTwoProjects();
	clones.locate("AP", "/home/me/agents-portal", api);

	clones.locate("AP", "/home/me/agents-portal", sessionOne);

	assert.equal(locatedEvents(log, "AP").length, 1);
});

test("another folder moves the project to that clone", () => {
	const { log, clones } = recordWithTwoProjects();
	clones.locate("AP", "/home/me/agents-portal", api);

	clones.locate("AP", "/srv/agents-portal", api);

	assert.equal(clones.get("AP")?.folder, "/srv/agents-portal");
	assert.equal(locatedEvents(log, "AP").length, 2);
});

test("going back to an earlier folder is a move too, judged against the newest", () => {
	const { log, clones } = recordWithTwoProjects();
	clones.locate("AP", "/home/me/one", api);
	clones.locate("AP", "/home/me/two", api);

	clones.locate("AP", "/home/me/one", api);

	assert.equal(clones.get("AP")?.folder, "/home/me/one");
	assert.equal(locatedEvents(log, "AP").length, 3);
});

test("the folder is kept as given, a / at its end included", () => {
	const { log, clones } = recordWithTwoProjects();
	clones.locate("AP", "/home/me/agents-portal", api);

	clones.locate("AP", "/home/me/agents-portal/", api);

	assert.equal(clones.get("AP")?.folder, "/home/me/agents-portal/");
	assert.equal(locatedEvents(log, "AP").length, 2);
});

test("each project has its own clone", () => {
	const { log, clones } = recordWithTwoProjects();
	clones.locate("AP", "/home/me/agents-portal", api);

	assert.equal(clones.get("XY"), undefined);
	clones.locate("XY", "/home/me/agents-portal", api);
	assert.equal(locatedEvents(log, "XY").length, 1);
});

test("an unknown project is refused, on reading and on locating", () => {
	const { log, clones } = recordWithTwoProjects();

	assert.throws(() => clones.get("ZZ"), UnknownProjectError);
	assert.throws(
		() => clones.locate("ZZ", "/home/me/agents-portal", api),
		UnknownProjectError,
	);
	assert.equal(locatedEvents(log, "ZZ").length, 0);
});
