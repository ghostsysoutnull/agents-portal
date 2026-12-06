import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { UnknownWorkItemError } from "../../src/record/unknown-work-item-error.ts";
import { WorkItemDoneError } from "../../src/record/work-item-done-error.ts";
import { WorkItemHeldError } from "../../src/record/work-item-held-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const found = {
	project: "AP",
	kind: "task",
	title: "Found in the middle of a session",
	description: "Not recorded before the claim.",
} as const;

type Setup = {
	readonly database: DatabaseSync;
	readonly log: EventLog;
	readonly workItems: WorkItems;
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
		claims: new Claims({ log, workItems, sessions, readings: readingsOf(log) }),
		setTime: (instant) => {
			now = instant;
		},
	};
}

function finish(log: EventLog, item: string): void {
	log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "item-finished",
		details: { item },
	});
}

function refuseEventsOfKind(database: DatabaseSync, kind: string): void {
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = '${kind}'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
}

function heldIn(claims: Claims, project: string) {
	return claims
		.getHeld(project)
		.map(({ item, session }) => ({ item, session }));
}

test("a claimed work item is held by the session that claimed it", () => {
	const { claims } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-1", session: 1 }]);
});

test("a claim began when the work item was claimed", () => {
	const { claims, setTime } = recordWithTwoSessions();
	setTime(noon.add({ minutes: 5 }));

	claims.begin({ item: "AP-1", session: 1 });

	const times = claims.getHeld("AP").map((claim) => claim.beganAt.toString());
	assert.deepEqual(times, ["2026-12-04T12:05:00Z"]);
});

test("a claimed work item is started", () => {
	const { claims, workItems } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });

	assert.equal(workItems.get("AP-1").status, "started");
});

test("a claim adds one item-claimed event, done by the session", () => {
	const { claims, log } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 2 });

	const added = log
		.getEvents("AP")
		.filter((event) => event.kind === "item-claimed")
		.map(({ actor, details }) => ({ actor, details }));
	assert.deepEqual(added, [
		{ actor: { kind: "session", session: 2 }, details: { item: "AP-1" } },
	]);
});

test("a claim on a held work item is refused", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	const claimHeld = () => claims.begin({ item: "AP-1", session: 2 });

	assert.throws(claimHeld, WorkItemHeldError);
});

test("the refusal says which session holds the work item", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	const claimHeld = () => claims.begin({ item: "AP-1", session: 2 });

	assert.throws(claimHeld, /session 1\b/);
});

test("a refused claim leaves the work item with the session that holds it", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	assert.throws(() => claims.begin({ item: "AP-1", session: 2 }));

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-1", session: 1 }]);
});

test("a refused claim leaves the refused session's own claim as it was", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	claims.begin({ item: "AP-2", session: 2 });

	assert.throws(() => claims.begin({ item: "AP-1", session: 2 }));

	assert.deepEqual(heldIn(claims, "AP"), [
		{ item: "AP-1", session: 1 },
		{ item: "AP-2", session: 2 },
	]);
});

test("claiming another work item ends the session's claim on the first", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	claims.begin({ item: "AP-2", session: 1 });

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-2", session: 1 }]);
});

test("a work item whose claim ended stays started", () => {
	const { claims, workItems } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	claims.begin({ item: "AP-2", session: 1 });

	assert.equal(workItems.get("AP-1").status, "started");
});

test("a work item whose claim ended is free for another session", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	claims.begin({ item: "AP-2", session: 1 });

	claims.begin({ item: "AP-1", session: 2 });

	assert.deepEqual(heldIn(claims, "AP"), [
		{ item: "AP-2", session: 1 },
		{ item: "AP-1", session: 2 },
	]);
});

test("two sessions hold different work items at once", () => {
	const { claims } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });
	claims.begin({ item: "AP-2", session: 2 });

	assert.deepEqual(heldIn(claims, "AP"), [
		{ item: "AP-1", session: 1 },
		{ item: "AP-2", session: 2 },
	]);
});

test("a session that claims the work item it holds keeps its claim as it was", () => {
	const { claims, setTime } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	setTime(noon.add({ minutes: 5 }));

	claims.begin({ item: "AP-1", session: 1 });

	const times = claims.getHeld("AP").map((claim) => claim.beganAt.toString());
	assert.deepEqual(times, ["2026-12-04T12:00:00Z"]);
});

test("a session that claims the work item it holds adds no event", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	const before = log.getEvents("AP").length;

	claims.begin({ item: "AP-1", session: 1 });

	assert.equal(log.getEvents("AP").length, before);
});

test("finishing a work item ends the claim on it", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	finish(log, "AP-1");

	assert.deepEqual(heldIn(claims, "AP"), []);
});

test("a claim on a done work item is refused", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	finish(log, "AP-1");

	const claimDone = () => claims.begin({ item: "AP-1", session: 2 });

	assert.throws(claimDone, WorkItemDoneError);
});

test("a claim on a work item that does not exist is refused", () => {
	const { claims } = recordWithTwoSessions();

	const claim = () => claims.begin({ item: "AP-9", session: 1 });

	assert.throws(claim, UnknownWorkItemError);
});

test("a claim by a session that does not exist in the work item's project is refused", () => {
	const { claims } = recordWithTwoSessions();

	const claim = () => claims.begin({ item: "XY-1", session: 2 });

	assert.throws(claim, UnknownSessionError);
});

test("the claims held in a project leave out those of other projects", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	claims.begin({ item: "XY-1", session: 1 });

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-1", session: 1 }]);
});

test("a project with no claims has an empty list of them", () => {
	const { claims } = recordWithTwoSessions();

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("the claims of a project that does not exist are refused", () => {
	const { claims } = recordWithTwoSessions();

	assert.throws(() => claims.getHeld("ZZ"), UnknownProjectError);
});

test("a claim on a new work item answers with the new id", () => {
	const { claims } = recordWithTwoSessions();

	const id = claims.beginOnNewItem(found, 1);

	assert.equal(id, "AP-4");
});

test("a claim on a new work item creates it as described", () => {
	const { claims, workItems } = recordWithTwoSessions();

	const id = claims.beginOnNewItem(found, 1);

	assert.deepEqual(workItems.get(id), {
		id: "AP-4",
		kind: "task",
		title: "Found in the middle of a session",
		description: "Not recorded before the claim.",
		status: "started",
	});
});

test("a claim on a new work item is held by the session", () => {
	const { claims } = recordWithTwoSessions();

	claims.beginOnNewItem(found, 2);

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-4", session: 2 }]);
});

test("a claim on a new work item ends the session's claim on the first", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	claims.beginOnNewItem(found, 1);

	assert.deepEqual(heldIn(claims, "AP"), [{ item: "AP-4", session: 1 }]);
});

test("a claim on a new work item adds two events, both done by the session", () => {
	const { claims, log } = recordWithTwoSessions();
	const before = log.getEvents("AP").length;

	claims.beginOnNewItem(found, 1);

	const added = log
		.getEvents("AP")
		.slice(before)
		.map(({ actor, kind }) => ({ actor, kind }));
	assert.deepEqual(added, [
		{ actor: { kind: "session", session: 1 }, kind: "item-created" },
		{ actor: { kind: "session", session: 1 }, kind: "item-claimed" },
	]);
});

test("a claim on a new work item that cannot be recorded leaves no work item behind", () => {
	const { claims, database, workItems } = recordWithTwoSessions();
	refuseEventsOfKind(database, "item-claimed");

	assert.throws(() => claims.beginOnNewItem(found, 1), /refused by the test/);

	assert.equal(workItems.getAll("AP").length, 3);
});

test("a claim on a new work item by a session that does not exist is refused", () => {
	const { claims } = recordWithTwoSessions();

	assert.throws(() => claims.beginOnNewItem(found, 9), UnknownSessionError);
});

test("a second Claims on the same log reads what the first one began", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	const projects = new Projects(log, readingsOf(log));

	const second = new Claims({
		log,
		workItems: new WorkItems(log, projects, readingsOf(log)),
		sessions: new Sessions(log, projects),
		readings: readingsOf(log),
	});

	assert.deepEqual(heldIn(second, "AP"), [{ item: "AP-1", session: 1 }]);
});
