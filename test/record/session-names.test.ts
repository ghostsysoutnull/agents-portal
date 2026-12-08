import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { SessionNameDoesNotFitError } from "../../src/record/session-name-does-not-fit-error.ts";
import { Sessions } from "../../src/record/sessions.ts";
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

function refuseEventsOfKind(database: DatabaseSync, kind: string): void {
	database.exec(`
		CREATE TRIGGER refused_by_the_test BEFORE INSERT ON event
		WHEN NEW.kind = '${kind}'
		BEGIN SELECT RAISE(ABORT, 'refused by the test'); END;
	`);
}

// The kinds of the events a project has from the count given on, in order.
function kindsAddedAfter(log: EventLog, count: number): string[] {
	return log
		.getEvents("AP")
		.slice(count)
		.map(({ kind }) => kind);
}

function namings(log: EventLog) {
	return log
		.getEvents("AP")
		.filter((event) => event.kind === "session-named")
		.map(({ actor, details }) => ({ actor, details }));
}

test("a claim with a name names the session", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.equal(sessions.get("AP", 1).name, "session names");
});

test("a session that gave no name has none", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });

	assert.equal("name" in sessions.get("AP", 1), false);
});

test("a name is given to the session that claims and to no other", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 2, sessionName: "session names" });

	assert.equal("name" in sessions.get("AP", 1), false);
});

test("a session of the same number in another project keeps no name of it", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.equal("name" in sessions.get("XY", 1), false);
});

test("a claim with a name adds session-named, done by the session, with the name", () => {
	const { claims, log } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 2, sessionName: "session names" });

	assert.deepEqual(namings(log), [
		{
			actor: { kind: "session", session: 2 },
			details: { name: "session names" },
		},
	]);
});

test("a claim with a name adds session-named right before item-claimed", () => {
	const { claims, log } = recordWithTwoSessions();
	const before = log.getEvents("AP").length;

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.deepEqual(kindsAddedAfter(log, before), [
		"session-named",
		"item-claimed",
	]);
});

test("a claim without a name adds no session-named", () => {
	const { claims, log } = recordWithTwoSessions();

	claims.begin({ item: "AP-1", session: 1 });

	assert.deepEqual(namings(log), []);
});

test("a name that cannot be recorded leaves the work item unclaimed", () => {
	const { claims, database } = recordWithTwoSessions();
	refuseEventsOfKind(database, "session-named");

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 1, sessionName: "names" }),
		/refused by the test/,
	);

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("a claim that cannot be recorded leaves the session without the name", () => {
	const { claims, database, sessions } = recordWithTwoSessions();
	refuseEventsOfKind(database, "item-claimed");

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 1, sessionName: "names" }),
		/refused by the test/,
	);

	assert.equal("name" in sessions.get("AP", 1), false);
});

test("a session's name is the newest it gave", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.begin({ item: "AP-2", session: 1, sessionName: "tab titles" });

	assert.equal(sessions.get("AP", 1).name, "tab titles");
});

test("a later claim without a name leaves the session its name", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.begin({ item: "AP-2", session: 1 });

	assert.equal(sessions.get("AP", 1).name, "session names");
});

test("a name equal to the one the session has adds no session-named", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.begin({ item: "AP-2", session: 1, sessionName: "session names" });

	assert.equal(namings(log).length, 1);
});

test("a name that differs in its capitals alone is another name", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.begin({ item: "AP-2", session: 1, sessionName: "Session names" });

	assert.equal(sessions.get("AP", 1).name, "Session names");
});

test("two sessions may have the same name", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.begin({ item: "AP-2", session: 2, sessionName: "session names" });

	assert.deepEqual(
		sessions.getAll("AP").map(({ name }) => name),
		["session names", "session names"],
	);
});

test("a session that claims the work item it holds with a new name adds session-named alone", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	const before = log.getEvents("AP").length;

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.deepEqual(kindsAddedAfter(log, before), ["session-named"]);
});

test("a session that claims the work item it holds with the name it has adds no event", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });
	const before = log.getEvents("AP").length;

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.deepEqual(kindsAddedAfter(log, before), []);
});

test("a refused claim on a work item another session holds names nothing", () => {
	const { claims, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 2, sessionName: "names" }),
		WorkItemHeldError,
	);

	assert.equal("name" in sessions.get("AP", 2), false);
});

test("a refused claim on a done work item names nothing", () => {
	const { claims, log, sessions } = recordWithTwoSessions();
	log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "item-finished",
		details: { item: "AP-1" },
	});

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 2, sessionName: "names" }),
		WorkItemDoneError,
	);

	assert.equal("name" in sessions.get("AP", 2), false);
});

test("the refusal names the session that holds the work item with its name", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 2, sessionName: "telegram answers" });

	assert.throws(() => claims.begin({ item: "AP-1", session: 1 }), {
		message:
			'Work item AP-1 is held by session 2 "telegram answers": claim another work item, or ask that session to finish or hand off.',
	});
});

test("the refusal names a session with no name by its number alone", () => {
	const { claims } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 2 });

	assert.throws(() => claims.begin({ item: "AP-1", session: 1 }), {
		message:
			"Work item AP-1 is held by session 2: claim another work item, or ask that session to finish or hand off.",
	});
});

for (const [what, name] of [
	["one character", "a"],
	["30 characters", "a".repeat(30)],
	["a space in its middle", "session names"],
	["an apostrophe", "the tab's title"],
] as const) {
	test(`a name of ${what} fits`, () => {
		const { claims, sessions } = recordWithTwoSessions();

		claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.equal(sessions.get("AP", 1).name, name);
	});
}

for (const [what, name] of [
	["no characters", ""],
	["31 characters", "a".repeat(31)],
	["a line break in its middle", "session\nnames"],
	["a line break at its end", "session names\n"],
	["a carriage return", "session\rnames"],
	["a tab in its middle", "session\tnames"],
	["the escape character", "session\u001bnames"],
	["the character U+009F", "session\u009fnames"],
	["the line separator U+2028", "session\u2028names"],
	["the paragraph separator U+2029", "session\u2029names"],
	["a space at its start", " names"],
	["a space at its end", "names "],
	["spaces alone", "   "],
	["a quotation mark", 'the "tab" title'],
] as const) {
	test(`a name of ${what} is refused`, () => {
		const { claims } = recordWithTwoSessions();

		const claimNamed = () =>
			claims.begin({ item: "AP-1", session: 1, sessionName: name });

		assert.throws(claimNamed, SessionNameDoesNotFitError);
	});
}

test("a name that does not fit leaves the work item unclaimed", () => {
	const { claims } = recordWithTwoSessions();

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 1, sessionName: "" }),
		SessionNameDoesNotFitError,
	);

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("a name that does not fit is refused before the work item is looked for", () => {
	const { claims } = recordWithTwoSessions();

	const claimUnknown = () =>
		claims.begin({ item: "AP-9", session: 1, sessionName: "" });

	assert.throws(claimUnknown, SessionNameDoesNotFitError);
});

test("of two things wrong with a name, its length is named before its line break", () => {
	const { claims } = recordWithTwoSessions();

	const claimNamed = () =>
		claims.begin({
			item: "AP-1",
			session: 1,
			sessionName: `${"a".repeat(30)}\n`,
		});

	assert.throws(claimNamed, {
		message:
			"The session's name does not fit: it is 31 characters long and the limit is 30. Fix it and claim again.",
	});
});

test("a claim by a session that has ended names nothing", () => {
	const { claims, log } = recordWithTwoSessions();
	log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "handoff-recorded",
		details: { done: "", left: "", learned: "" },
	});

	assert.throws(
		() => claims.begin({ item: "AP-1", session: 1, sessionName: "names" }),
		SessionEndedError,
	);

	assert.deepEqual(namings(log), []);
});

test("a claim with a name that fits on a work item that does not exist names nothing", () => {
	const { claims, log } = recordWithTwoSessions();

	assert.throws(
		() => claims.begin({ item: "AP-9", session: 1, sessionName: "names" }),
		UnknownWorkItemError,
	);

	assert.deepEqual(namings(log), []);
});

test("a session found dead that claims with a name gets the name", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	setTime(noon.add({ hours: 1 }));

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.equal(sessions.get("AP", 1).name, "session names");
});

test("a claim on a new work item with the name the session has adds no session-named", () => {
	const { claims, log } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	claims.beginOnNewItem(found, 1, "session names");

	assert.equal(namings(log).length, 1);
});

test("a claim on a new work item with a name names the session", () => {
	const { claims, sessions } = recordWithTwoSessions();

	claims.beginOnNewItem(found, 1, "session names");

	assert.equal(sessions.get("AP", 1).name, "session names");
});

test("a claim on a new work item with a name adds item-created, session-named, item-claimed", () => {
	const { claims, log } = recordWithTwoSessions();
	const before = log.getEvents("AP").length;

	claims.beginOnNewItem(found, 1, "session names");

	assert.deepEqual(kindsAddedAfter(log, before), [
		"item-created",
		"session-named",
		"item-claimed",
	]);
});

test("a claim on a new work item with a name that does not fit leaves no work item behind", () => {
	const { claims, workItems } = recordWithTwoSessions();

	assert.throws(
		() => claims.beginOnNewItem(found, 1, "session\nnames"),
		SessionNameDoesNotFitError,
	);

	assert.equal(workItems.getAll("AP").length, 3);
});

test("a session that handed off keeps its name", () => {
	const { claims, log, sessions } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "handoff-recorded",
		details: { done: "", left: "", learned: "" },
	});

	const { state, name } = sessions.get("AP", 1);
	assert.deepEqual({ state, name }, { state: "ended", name: "session names" });
});

test("a session found dead keeps its name", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	setTime(noon.add({ hours: 1 }));

	const { state, name } = sessions.get("AP", 1);
	assert.deepEqual({ state, name }, { state: "dead", name: "session names" });
});

test("a naming alone is a sign of life", () => {
	const { claims, sessions, setTime } = recordWithTwoSessions();
	claims.begin({ item: "AP-1", session: 1 });
	const later = noon.add({ minutes: 10 });
	setTime(later);

	claims.begin({ item: "AP-1", session: 1, sessionName: "session names" });

	assert.equal(
		sessions.get("AP", 1).lastSignOfLife.toString(),
		later.toString(),
	);
});
