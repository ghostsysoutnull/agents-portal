import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Briefings } from "../../src/record/briefings.ts";
import { Claims } from "../../src/record/claims.ts";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Handoffs } from "../../src/record/handoffs.ts";
import { Projects } from "../../src/record/projects.ts";
import { SessionEndedError } from "../../src/record/session-ended-error.ts";
import { Sessions } from "../../src/record/sessions.ts";
import { SignsOfLife } from "../../src/record/signs-of-life.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { WorkItems } from "../../src/record/work-items.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };

const handoffBy = (session: number) => ({
	project: "AP",
	session,
	done: "What was done.",
	left: "What is left.",
	learned: "What was learned.",
	itemsDone: [],
	itemsLeft: [],
});

type Setup = {
	readonly log: EventLog;
	readonly workItems: WorkItems;
	readonly sessions: Sessions;
	readonly claims: Claims;
	readonly handoffs: Handoffs;
	readonly signsOfLife: SignsOfLife;
	readonly briefings: Briefings;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the tasks AP-1 and AP-2, and the sessions 1 and 2, both
// opened at noon.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	const workItems = new WorkItems(log, projects, readingsOf(log));
	const sessions = new Sessions(log, projects);
	const claims = new Claims({
		log,
		workItems,
		sessions,
		readings: readingsOf(log),
	});
	const handoffs = new Handoffs({ log, workItems, sessions, claims });
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const title of ["The first task", "The second task"]) {
		workItems.create(
			{ project: "AP", kind: "task", title, description: "" },
			api,
		);
	}
	sessions.open({ project: "AP", agent: "Claude Code" });
	sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		log,
		workItems,
		sessions,
		claims,
		handoffs,
		signsOfLife: new SignsOfLife(log, sessions, claims),
		briefings: new Briefings({ workItems, claims, handoffs, sessions }),
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// The same record, with AP-1 held by session 1 since noon.
function recordWithItemHeld(): Setup {
	const setup = recordWithTwoSessions();
	setup.claims.begin({ item: "AP-1", session: 1 });
	return setup;
}

function heldIn(claims: Claims) {
	return claims.getHeld("AP").map(({ item, session }) => ({ item, session }));
}

test("a session silent for less than 30 minutes is live", () => {
	const { atMinute, sessions } = recordWithTwoSessions();

	atMinute(29);

	assert.equal(sessions.get("AP", 1).state, "live");
});

test("a session silent for 30 minutes is dead", () => {
	const { atMinute, sessions } = recordWithTwoSessions();

	atMinute(30);

	assert.equal(sessions.get("AP", 1).state, "dead");
});

test("a new session's last sign of life is its lead", () => {
	const { atMinute, sessions } = recordWithTwoSessions();

	atMinute(10);

	assert.equal(
		sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:00:00Z",
	);
});

test("an event done by a session is its last sign of life", () => {
	const { atMinute, claims, sessions } = recordWithTwoSessions();
	atMinute(10);

	claims.begin({ item: "AP-1", session: 1 });

	assert.equal(
		sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:10:00Z",
	);
});

test("a session is live for 30 minutes after its last sign of life", () => {
	const { atMinute, claims, sessions } = recordWithTwoSessions();
	atMinute(20);
	claims.begin({ item: "AP-1", session: 1 });

	atMinute(45);

	assert.equal(sessions.get("AP", 1).state, "live");
});

test("another session's events are not a sign of life", () => {
	const { atMinute, claims, sessions } = recordWithTwoSessions();
	atMinute(20);
	claims.begin({ item: "AP-1", session: 2 });

	atMinute(30);

	const states = sessions.getAll("AP").map((session) => session.state);
	assert.deepEqual(states, ["dead", "live"]);
});

test("a session that handed off is ended, however long ago", () => {
	const { atMinute, handoffs, sessions } = recordWithTwoSessions();
	handoffs.record(handoffBy(1));

	atMinute(60);

	assert.equal(sessions.get("AP", 1).state, "ended");
});

test("a sign of life keeps a session live", () => {
	const { atMinute, sessions, signsOfLife } = recordWithTwoSessions();
	atMinute(20);

	signsOfLife.record({ project: "AP", session: 1 });

	atMinute(45);
	assert.equal(sessions.get("AP", 1).state, "live");
});

test("a sign of life adds one session-seen event, done by the session", () => {
	const { atMinute, log, signsOfLife } = recordWithTwoSessions();
	const before = log.getEvents("AP").length;
	atMinute(20);

	signsOfLife.record({ project: "AP", session: 1 });

	const added = log
		.getEvents("AP")
		.slice(before)
		.map(({ actor, kind, details }) => ({ actor, kind, details }));
	assert.deepEqual(added, [
		{ actor: sessionOne, kind: "session-seen", details: {} },
	]);
});

test("a sign of life from a live session says it did not come back", () => {
	const { atMinute, signsOfLife } = recordWithTwoSessions();
	atMinute(20);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: false });
});

test("a sign of life from a session that does not exist is refused", () => {
	const { signsOfLife } = recordWithTwoSessions();

	const record = () => signsOfLife.record({ project: "AP", session: 9 });

	assert.throws(record, UnknownSessionError);
});

test("a sign of life from a session that handed off is refused", () => {
	const { handoffs, signsOfLife } = recordWithTwoSessions();
	handoffs.record(handoffBy(1));

	const record = () => signsOfLife.record({ project: "AP", session: 1 });

	assert.throws(record, SessionEndedError);
});

test("a dead session holds no claim", () => {
	const { atMinute, claims } = recordWithItemHeld();

	atMinute(30);

	assert.deepEqual(claims.getHeld("AP"), []);
});

test("the work item a dead session held stays started", () => {
	const { atMinute, workItems } = recordWithItemHeld();

	atMinute(30);

	assert.equal(workItems.get("AP-1").status, "started");
});

test("the work item a dead session held is free for another session", () => {
	const { atMinute, claims } = recordWithItemHeld();
	atMinute(30);

	claims.begin({ item: "AP-1", session: 2 });

	assert.deepEqual(heldIn(claims), [{ item: "AP-1", session: 2 }]);
});

test("a claim goes on while its session shows signs of life", () => {
	const { atMinute, claims, signsOfLife } = recordWithItemHeld();
	atMinute(20);
	signsOfLife.record({ project: "AP", session: 1 });

	atMinute(45);

	const began = claims.getHeld("AP").map((claim) => claim.beganAt.toString());
	assert.deepEqual(began, ["2026-12-04T12:00:00Z"]);
});

test("a dead session that calls again is live again", () => {
	const { atMinute, sessions, signsOfLife } = recordWithTwoSessions();
	atMinute(40);

	signsOfLife.record({ project: "AP", session: 1 });

	assert.equal(sessions.get("AP", 1).state, "live");
});

test("a session that comes back holding nothing says only that it came back", () => {
	const { atMinute, signsOfLife } = recordWithTwoSessions();
	atMinute(40);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true });
});

test("a session that comes back gets its claim back when the work item is free", () => {
	const { atMinute, claims, signsOfLife } = recordWithItemHeld();
	atMinute(40);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: true });
	assert.deepEqual(heldIn(claims), [{ item: "AP-1", session: 1 }]);
});

test("a claim that was got back began when the session came back", () => {
	const { atMinute, claims, signsOfLife } = recordWithItemHeld();
	atMinute(40);

	signsOfLife.record({ project: "AP", session: 1 });

	const began = claims.getHeld("AP").map((claim) => claim.beganAt.toString());
	assert.deepEqual(began, ["2026-12-04T12:40:00Z"]);
});

test("coming back to a free work item adds a session-seen and an item-claimed event", () => {
	const { atMinute, log, signsOfLife } = recordWithItemHeld();
	const before = log.getEvents("AP").length;
	atMinute(40);

	signsOfLife.record({ project: "AP", session: 1 });

	const added = log
		.getEvents("AP")
		.slice(before)
		.map(({ actor, kind, details }) => ({ actor, kind, details }));
	assert.deepEqual(added, [
		{ actor: sessionOne, kind: "session-seen", details: {} },
		{ actor: sessionOne, kind: "item-claimed", details: { item: "AP-1" } },
	]);
});

test("a session that comes back is told when another session took its work item", () => {
	const { atMinute, claims, signsOfLife } = recordWithItemHeld();
	atMinute(31);
	claims.begin({ item: "AP-1", session: 2 });
	atMinute(40);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: false });
	assert.deepEqual(heldIn(claims), [{ item: "AP-1", session: 2 }]);
});

test("a session that comes back is told when its work item was finished meanwhile", () => {
	const { atMinute, claims, signsOfLife, workItems } = recordWithItemHeld();
	atMinute(31);
	claims.begin({ item: "AP-1", session: 2 });
	claims.finish({ item: "AP-1", session: 2 });
	atMinute(40);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: false });
	assert.equal(workItems.get("AP-1").status, "done");
});

test("a session that comes back gets its claim back when the other session let go", () => {
	const { atMinute, claims, signsOfLife } = recordWithItemHeld();
	atMinute(31);
	claims.begin({ item: "AP-1", session: 2 });
	claims.begin({ item: "AP-2", session: 2 });
	atMinute(40);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: true });
});

test("a session that came back does not come back again at its next sign of life", () => {
	const { atMinute, signsOfLife } = recordWithItemHeld();
	atMinute(40);
	signsOfLife.record({ project: "AP", session: 1 });
	atMinute(45);

	const answer = signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: false });
});

test("a session that came back dies again after 30 more minutes of silence", () => {
	const { atMinute, claims, sessions, signsOfLife } = recordWithItemHeld();
	atMinute(40);
	signsOfLife.record({ project: "AP", session: 1 });

	atMinute(70);

	assert.equal(sessions.get("AP", 1).state, "dead");
	assert.deepEqual(claims.getHeld("AP"), []);
});

test("a dead session that claims a work item is live again and holds it", () => {
	const { atMinute, claims, sessions } = recordWithItemHeld();
	atMinute(40);

	claims.begin({ item: "AP-2", session: 1 });

	assert.equal(sessions.get("AP", 1).state, "live");
	assert.deepEqual(heldIn(claims), [{ item: "AP-2", session: 1 }]);
});

test("a session taken for dead can still hand off, and mark done what it claimed", () => {
	const { atMinute, handoffs, sessions, workItems } = recordWithItemHeld();
	atMinute(40);

	handoffs.record({ ...handoffBy(1), itemsDone: [{ item: "AP-1" }] });

	assert.equal(sessions.get("AP", 1).state, "ended");
	assert.equal(workItems.get("AP-1").status, "done");
});

test("a briefing names a dead session, with the work item it held and its last sign of life", () => {
	const { atMinute, briefings } = recordWithItemHeld();

	atMinute(30);

	const named = briefings
		.get("AP")
		.deadSessions.filter((dead) => dead.session === 1)
		.map(({ lastSignOfLife, ...rest }) => ({
			...rest,
			lastSignOfLife: lastSignOfLife.toString(),
		}));
	assert.deepEqual(named, [
		{
			session: 1,
			item: { id: "AP-1", kind: "task", title: "The first task" },
			lastSignOfLife: "2026-12-04T12:00:00Z",
		},
	]);
});

test("a briefing names a dead session that held nothing without a work item", () => {
	const { atMinute, briefings } = recordWithItemHeld();

	atMinute(30);

	const [second] = briefings
		.get("AP")
		.deadSessions.filter((dead) => dead.session === 2);
	assert.ok(second);
	assert.equal("item" in second, false);
});

test("a briefing does not name the live sessions among the dead", () => {
	const { atMinute, briefings } = recordWithItemHeld();

	atMinute(29);

	assert.deepEqual(briefings.get("AP").deadSessions, []);
});

test("a briefing does not name a dead session that came back", () => {
	const { atMinute, briefings, signsOfLife } = recordWithItemHeld();
	atMinute(40);

	signsOfLife.record({ project: "AP", session: 1 });

	const dead = briefings.get("AP").deadSessions.map((each) => each.session);
	assert.deepEqual(dead, [2]);
});

test("a briefing does not name a session found dead before the last handoff", () => {
	const { atMinute, briefings, claims, handoffs } = recordWithItemHeld();
	atMinute(25);
	claims.begin({ item: "AP-2", session: 2 });
	atMinute(40);

	handoffs.record(handoffBy(2));

	atMinute(50);
	assert.deepEqual(briefings.get("AP").deadSessions, []);
});

test("a briefing names a session found dead after the last handoff", () => {
	const { atMinute, briefings, handoffs } = recordWithItemHeld();
	atMinute(10);
	handoffs.record(handoffBy(2));

	atMinute(30);

	const dead = briefings.get("AP").deadSessions.map((each) => each.session);
	assert.deepEqual(dead, [1]);
});

test("a briefing does not name a session that handed off among the dead", () => {
	const { atMinute, briefings, handoffs } = recordWithItemHeld();
	handoffs.record(handoffBy(2));

	atMinute(60);

	const dead = briefings.get("AP").deadSessions.map((each) => each.session);
	assert.deepEqual(dead, [1]);
});
