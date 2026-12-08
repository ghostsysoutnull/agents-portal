import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = {
	readonly database: DatabaseSync;
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly setTime: (instant: Temporal.Instant) => void;
};

// The project AP has the work items AP-1, AP-2 and AP-3 and the sessions 1 and
// 2. The project XY has the work item XY-1 and the session 1.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const database = new DatabaseSync(":memory:");
	const log = new EventLog(database, { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	for (const [project, items, leads] of [
		["AP", 3, 2],
		["XY", 1, 1],
	] as const) {
		projects.create({ key: project, name: `The project ${project}` }, api);
		for (let item = 1; item <= items; item++) {
			const title = `Task ${item}`;
			workItems.create({ project, kind: "task", title, description: "" }, api);
		}
		for (let lead = 1; lead <= leads; lead++) {
			sessions.open({ project, agent: "Claude Code" });
		}
	}
	return {
		database,
		log,
		workItems,
		sessions,
		claims: new Claims({ log, workItems, sessions, readings: readingsOf(log) }),
		setTime: (instant) => {
			now = instant;
		},
	};
}

const later = Temporal.Instant.from("2026-12-04T12:05:00Z");
const muchLater = Temporal.Instant.from("2026-12-04T13:30:00Z");

// Each naming with its time as text: `assert.deepEqual` passes for any two
// instants, so the time is compared as its text.
function namingsOf(sessions: Sessions, project: string, session: number) {
	return sessions
		.getNamings(project, session)
		.map(({ name, at }) => ({ name, at: at.toString() }));
}

test("a session that named itself once has one naming, with the name and the time of the claim", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	setTime(later);

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.deepEqual(namingsOf(sessions, "AP", 1), [
		{ name: "session names", at: later.toString() },
	]);
});

test("a session that never named itself has no naming", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(sessions.getNamings("AP", 1), []);
});

test("the namings of a session are given oldest first", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	setTime(later);
	claims.begin({ item: "AP-1", session: 1, sessionName: "the design" });
	setTime(muchLater);

	claims.begin({ item: "AP-1", session: 1, sessionName: "the build" });

	assert.deepEqual(namingsOf(sessions, "AP", 1), [
		{ name: "the design", at: later.toString() },
		{ name: "the build", at: muchLater.toString() },
	]);
});

test("a claim with the name the session has is no naming", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	setTime(later);
	claims.begin({ item: "AP-1", session: 1, sessionName: "the design" });
	setTime(muchLater);

	claims.begin({ item: "AP-1", session: 1, sessionName: "the design" });

	assert.deepEqual(namingsOf(sessions, "AP", 1), [
		{ name: "the design", at: later.toString() },
	]);
});

test("a name taken again after another is a naming of its own", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "the design" });
	claims.begin({ item: "AP-1", session: 1, sessionName: "the build" });

	claims.begin({ item: "AP-1", session: 1, sessionName: "the design" });

	assert.deepEqual(
		sessions.getNamings("AP", 1).map(({ name }) => name),
		["the design", "the build", "the design"],
	);
});

test("the namings of another session of the project are not in", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 2, sessionName: "session names" });

	assert.deepEqual(sessions.getNamings("AP", 1), []);
});

test("the namings of a session of the same number in another project are not in", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.deepEqual(sessions.getNamings("XY", 1), []);
});

test("the namings of a session that does not exist are refused", () => {
	const { sessions } = recordWithTwoSessions();

	assert.throws(() => sessions.getNamings("AP", 99), UnknownSessionError);
});
