import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const sessionOne: Actor = { kind: "session", session: 1 };
const sessionTwo: Actor = { kind: "session", session: 2 };

const NOT_HELD = (item: string) =>
	`Work item ${item} is held by no session: there is no claim to release.`;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
	// The kind, the actor and the details of every item-released event of the
	// project AP, oldest first.
	readonly getReleases: () => readonly object[];
	// The number of events of the project AP.
	readonly countEvents: () => number;
};

// The project AP has the tasks AP-1 to AP-4 and the sessions 1 and 2. The
// project XY has the task XY-1.
function recordWithWorkItems(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	for (const project of ["AP", "AP", "AP", "AP", "XY"]) {
		record.workItems.create(
			{ project, kind: "task", title: "A task", description: "" },
			api,
		);
	}
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	record.sessions.open({ project: "AP", agent: "Claude Code" });
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
		getReleases: () => record.log.getEvents("AP").flatMap(releaseOf),
		countEvents: () => record.log.getEvents("AP").length,
	};
}

// The same record, with AP-1 held by session 1 since noon.
function recordWithTaskHeld(): Setup {
	const setup = recordWithWorkItems();
	setup.claims.begin({ item: "AP-1", session: 1 });
	return setup;
}

function releaseOf({ kind, actor, details }: RecordedEvent): object[] {
	return (kind as string) === "item-released" ? [{ kind, actor, details }] : [];
}

// Fails unless the call is refused with the line, and nothing was recorded.
function assertRefused(setup: Setup, call: () => void, line: string): void {
	const eventsBefore = setup.countEvents();
	assert.throws(call, { message: line });
	assert.equal(setup.countEvents(), eventsBefore);
}

test("a released work item is held by no session", () => {
	const setup = recordWithTaskHeld();

	setup.claims.release("AP-1", sessionOne);

	assert.equal(setup.claims.findHolder("AP-1"), undefined);
	assert.deepEqual(setup.claims.getHeld("AP"), []);
});

test("a released work item stays started", () => {
	const setup = recordWithTaskHeld();

	setup.claims.release("AP-1", sessionOne);

	assert.equal(setup.workItems.get("AP-1").status, "started");
});

test("a released claim ends at the time of the release", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(7);

	setup.claims.release("AP-1", sessionOne);

	const claims = setup.claims.getOfWorkItem("AP-1");
	assert.equal(claims.length, 1);
	assert.equal(claims[0]?.session, 1);
	assert.equal(claims[0]?.beganAt.toString(), noon.toString());
	assert.equal(
		claims[0]?.endedAt?.toString(),
		noon.add({ minutes: 7 }).toString(),
	);
});

test("a release records the work item and who released it", () => {
	const setup = recordWithTaskHeld();
	setup.claims.begin({ item: "AP-2", session: 2 });

	setup.claims.release("AP-1", sessionOne);
	setup.claims.release("AP-2", api);

	assert.deepEqual(setup.getReleases(), [
		{ kind: "item-released", actor: sessionOne, details: { item: "AP-1" } },
		{ kind: "item-released", actor: api, details: { item: "AP-2" } },
	]);
});

test("a session releases the claim another session holds", () => {
	const setup = recordWithTaskHeld();

	setup.claims.release("AP-1", sessionTwo);

	assert.equal(setup.claims.findHolder("AP-1"), undefined);
	assert.deepEqual(setup.getReleases(), [
		{ kind: "item-released", actor: sessionTwo, details: { item: "AP-1" } },
	]);
});

test("a release ends the claim on its work item alone", () => {
	const setup = recordWithTaskHeld();
	setup.claims.begin({ item: "AP-2", session: 2 });

	setup.claims.release("AP-1", sessionTwo);

	assert.equal(setup.claims.findHolder("AP-2"), 2);
});

test("a release is in the history of its work item", () => {
	const setup = recordWithTaskHeld();

	setup.claims.release("AP-1", sessionOne);

	const kinds = setup.workItems.getHistory("AP-1").map(({ kind }) => kind);
	assert.deepEqual(kinds, ["item-created", "item-claimed", "item-released"]);
});

test("a released work item is claimed again by another session", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionOne);
	setup.atMinute(5);

	setup.claims.begin({ item: "AP-1", session: 2 });

	assert.equal(setup.claims.findHolder("AP-1"), 2);
	const claims = setup.claims.getOfWorkItem("AP-1");
	assert.deepEqual(
		claims.map(({ session }) => session),
		[1, 2],
	);
	assert.equal(
		claims[1]?.beganAt.toString(),
		noon.add({ minutes: 5 }).toString(),
	);
	assert.equal(claims[1]?.endedAt, undefined);
});

test("a released work item is claimed again by the session that held it", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionTwo);

	setup.claims.begin({ item: "AP-1", session: 1 });

	assert.equal(setup.claims.findHolder("AP-1"), 1);
	assert.equal(setup.claims.getOfWorkItem("AP-1").length, 2);
});

test("the session whose claim was released cannot finish the work item", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionTwo);

	assertRefused(
		setup,
		() => setup.claims.finish({ item: "AP-1", session: 1 }),
		"Session 1 does not hold work item AP-1: claim the work item first.",
	);
});

test("a session whose claim was released and that falls silent has no claim that lapsed", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionTwo);

	setup.atMinute(31);

	assert.deepEqual(setup.claims.getLapsed("AP"), []);
});

test("a work item that was never claimed is not released", () => {
	const setup = recordWithWorkItems();

	assertRefused(
		setup,
		() => setup.claims.release("AP-2", sessionOne),
		NOT_HELD("AP-2"),
	);
});

test("a work item that was released is not released again", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionOne);

	assertRefused(
		setup,
		() => setup.claims.release("AP-1", sessionOne),
		NOT_HELD("AP-1"),
	);
});

test("a done work item is not released", () => {
	const setup = recordWithTaskHeld();
	setup.claims.finish({ item: "AP-1", session: 1 });

	assertRefused(
		setup,
		() => setup.claims.release("AP-1", sessionOne),
		NOT_HELD("AP-1"),
	);
});

test("an archived work item is not released", () => {
	const setup = recordWithWorkItems();
	setup.archive.archiveWorkItem("AP-3", api);

	assertRefused(
		setup,
		() => setup.claims.release("AP-3", sessionOne),
		NOT_HELD("AP-3"),
	);
});

test("a work item whose session was found dead is not released", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(31);

	assertRefused(
		setup,
		() => setup.claims.release("AP-1", api),
		NOT_HELD("AP-1"),
	);
});

test("a work item that does not exist is not released", () => {
	const setup = recordWithWorkItems();

	assertRefused(
		setup,
		() => setup.claims.release("AP-99", sessionOne),
		"There is no work item AP-99: list the project's work items.",
	);
});

test("a release in one project leaves the same number in another project alone", () => {
	const setup = recordWithTaskHeld();
	setup.sessions.open({ project: "XY", agent: "Claude Code" });
	setup.claims.begin({ item: "XY-1", session: 1 });

	setup.claims.release("AP-1", api);

	assert.equal(setup.claims.findHolder("XY-1"), 1);
});

test("the session whose claim was released can still mark the work item done at its handoff", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionTwo);

	setup.handoffs.record({
		project: "AP",
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item: "AP-1" }],
		itemsLeft: [],
	});

	assert.equal(setup.workItems.get("AP-1").status, "done");
});

test("a released work item can be archived", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", sessionOne);

	setup.archive.archiveWorkItem("AP-1", sessionOne);

	assert.equal(setup.workItems.get("AP-1").status, "archived");
});

test("a dead session gets its work item back when the session that took it was released", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(31);
	setup.claims.begin({ item: "AP-1", session: 2 });
	setup.claims.release("AP-1", sessionTwo);
	setup.atMinute(40);

	const answer = setup.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item: "AP-1", regained: true });
	assert.equal(setup.claims.findHolder("AP-1"), 1);
});

test("a session whose claim was released and that is found dead has no work item in the briefing", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", api);
	setup.atMinute(31);

	const dead = setup.briefings
		.get("AP")
		.deadSessions.filter(({ session }) => session === 1);

	assert.equal(dead.length, 1);
	assert.equal(dead[0]?.item, undefined);
});

test("a session whose claim was released gets nothing back when it returns from the dead", () => {
	const setup = recordWithTaskHeld();
	setup.claims.release("AP-1", api);
	setup.atMinute(40);

	const answer = setup.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true });
	assert.equal(setup.claims.findHolder("AP-1"), undefined);
});

test("a release by a session is its sign of life", () => {
	const setup = recordWithTaskHeld();
	setup.atMinute(20);
	setup.claims.release("AP-1", sessionTwo);
	setup.atMinute(45);

	const states = setup.sessions
		.getAll("AP")
		.map(({ number, state }) => ({ number, state }));

	assert.deepEqual(states, [
		{ number: 1, state: "dead" },
		{ number: 2, state: "live" },
	]);
});

test("a release is in the feed, with the work item and the session", () => {
	const setup = recordWithTaskHeld();

	setup.claims.release("AP-1", sessionTwo);

	const [newest] = setup.activityFeed.getOf("AP");
	assert.equal(newest?.what, "item-released");
	assert.equal(newest?.item, "AP-1");
	assert.equal(newest?.itemTitle, "A task");
	assert.equal(newest?.session, 2);
});
