import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXTURE_SESSION_ID, fixtureBatch } from "../telemetry/batches.ts";
import { handoffSections, Portal, task } from "./portal.ts";

const FIXTURE_SUB_AGENT = "abfbfc96b834fdacd";

// A portal with the project AP and its task AP-1, and nothing else.
async function portalWithTask(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	return portal;
}

// The same, with the session 1 that took the lead at noon, led by the Claude
// Code session of the fixture batches.
async function portalWithLead(): Promise<Portal> {
	const portal = await portalWithTask();
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	return portal;
}

function numbersOf(sessions: { session: { number: number } }[]): number[] {
	return sessions.map(({ session }) => session.number);
}

test("the activity of a project that does not exist is refused as not found", async () => {
	const portal = new Portal();

	const { status } = await portal.get("/projects/NOPE/activity");

	assert.equal(status, 404);
});

test("a project with nothing in it answers empty lists", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body, {
		asOf: "2026-12-04T12:00:00Z",
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
		telegram: { connected: false, on: false },
	});
});

test("a live session is answered with its runs", async () => {
	const portal = await portalWithLead();

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.sessions.map(
			({ session, runs }: { session: object; runs: object }) => [session, runs],
		),
		[
			[
				{
					number: 1,
					agent: "Claude Code",
					claudeCodeSessionId: FIXTURE_SESSION_ID,
					startedAt: "2026-12-04T12:00:00Z",
					lastSignOfLife: "2026-12-04T12:00:00Z",
					state: "live",
				},
				[{ startedAt: "2026-12-04T12:00:00Z", usage: [], workingMs: 0 }],
			],
		],
	);
});

test("the live sessions are answered oldest first", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(numbersOf(body.sessions), [1, 2]);
});

test("a dead session is answered among the dead sessions, not the live ones", async () => {
	const portal = await portalWithLead();
	portal.atMinute(40);

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		[body.sessions, body.deadSessions],
		[[], [{ session: 1, lastSignOfLife: "2026-12-04T12:00:00Z" }]],
	);
});

test("a session that handed off is answered neither as live nor as dead", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(40);

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual([body.sessions, body.deadSessions], [[], []]);
});

test("a session that holds a work item is answered with it and since when", async () => {
	const portal = await portalWithLead();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP/activity");

	const [{ item, heldSince }] = body.sessions;
	assert.deepEqual([item.id, heldSince], ["AP-1", "2026-12-04T12:05:00Z"]);
});

test("a session that holds no work item is answered without one", async () => {
	const portal = await portalWithLead();

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(Object.keys(body.sessions[0]), [
		"session",
		"humanSpokeAt",
		"runs",
	]);
});

test("the feed is answered newest first, with its times as text", async () => {
	const portal = await portalWithLead();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed, [
		{
			at: "2026-12-04T12:05:00Z",
			what: "item-claimed",
			session: 1,
			item: "AP-1",
			itemTitle: "The first task",
		},
		{ at: "2026-12-04T12:00:00Z", what: "session-took-lead", session: 1 },
		{
			at: "2026-12-04T12:00:00Z",
			what: "item-created",
			item: "AP-1",
			itemTitle: "The first task",
		},
	]);
});

test("a sub-agent reported by Claude Code is answered as a run, and in the feed as one entry with its start", async () => {
	const portal = await portalWithLead();
	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));

	const { body } = await portal.get("/projects/AP/activity");

	const subAgentRun = body.sessions[0].runs[1];
	const subAgentEntries = body.feed.filter(
		(entry: { subAgentId?: string }) => entry.subAgentId !== undefined,
	);
	assert.deepEqual(
		[subAgentRun.finishedAt, subAgentEntries],
		[
			"2026-12-05T16:11:16.296Z",
			[
				{
					at: "2026-12-05T16:11:16.296Z",
					what: "sub-agent-finished",
					session: 1,
					subAgentId: FIXTURE_SUB_AGENT,
					subAgentType: "Explore",
					startedAt: "2026-12-05T16:11:13.218Z",
				},
			],
		],
	);
});

test("reading the activity is no sign of life of a session", async () => {
	const portal = await portalWithLead();
	portal.atMinute(40);

	await portal.get("/projects/AP/activity");

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "dead");
});

test("a feed entry names its work item by the title it has now", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/edit", { title: "A new title" });

	const { body } = await portal.get("/projects/AP/activity");

	const claimed = body.feed.find(
		(entry: { what: string }) => entry.what === "item-claimed",
	);
	assert.equal(claimed.itemTitle, "A new title");
});

test("a cause in the feed is answered with the titles of both work items", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A fault",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-2/finish", {
		session: 1,
		cause: "AP-1",
	});

	const { body } = await portal.get("/projects/AP/activity");

	const cause = body.feed.find(
		(entry: { what: string }) => entry.what === "cause-recorded",
	);
	assert.deepEqual(
		[cause.itemTitle, cause.causeTitle],
		["A fault", "The first task"],
	);
});

test("a work item of another project with the same number lends the feed no title", async () => {
	const portal = await portalWithTask();
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/XY/items", task("A task of XY"));

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.feed.map((entry: { itemTitle: string }) => entry.itemTitle),
		["The first task"],
	);
});

test("a note in the feed is answered with its whole text", async () => {
	const portal = await portalWithTask();
	const text = "  A remark.\n\nMore: a path. ";
	await portal.post("/projects/AP/items/AP-1/note", { text });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "note-added",
		item: "AP-1",
		itemTitle: "The first task",
		text,
	});
});

test("a handoff in the feed is answered with the whole of what it says was done", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "session-handed-off",
		session: 1,
		done: "What was done.",
	});
});
