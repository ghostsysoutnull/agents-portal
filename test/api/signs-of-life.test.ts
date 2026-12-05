import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;

async function lastEventKinds(
	portal: Portal,
	count: number,
): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(-count);
}

// AP-1 held by session 1 since noon, and session 1 silent since.
async function portalWithSession1Dead(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	return portal;
}

test("a read that names its session is a sign of life", async () => {
	const portal = await portalWithTwoSessions();

	await portal.get("/projects/AP/briefing?session=1");

	assert.deepEqual(await lastEventKinds(portal, 1), ["session-seen"]);
});

test("a read that names no session adds no event", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	await portal.get("/projects/AP/items");

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a write that names its session adds a sign of life before what it changes", async () => {
	const portal = await portalWithTwoSessions();

	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	assert.deepEqual(await lastEventKinds(portal, 2), [
		"session-seen",
		"item-claimed",
	]);
});

test("a call that is refused is still a sign of life of the session it names", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 2,
	});

	assert.equal(answer.status, 409);
	assert.deepEqual(await lastEventKinds(portal, 1), ["session-seen"]);
});

test("a call on a work item of another project is still a sign of life", async () => {
	const portal = await portalWithTwoSessions();

	await portal.post("/projects/AP/items/XY-1/claim", { session: 1 });

	assert.deepEqual(await lastEventKinds(portal, 1), ["session-seen"]);
});

test("a write whose body is malformed is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post("/projects/AP/items/AP-1/note", {
		text: "",
		session: 1,
	});

	assert.equal(answer.status, 400);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a write the record refuses for what it says is still a sign of life", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		done: "x".repeat(1001),
	});

	assert.equal(answer.status, 400);
	assert.deepEqual(await lastEventKinds(portal, 1), ["session-seen"]);
});

test("a read that names an ended session is refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.get("/projects/AP/briefing?session=1");

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /take the lead again/);
});

test("a write that names an ended session is refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post("/projects/AP/items/AP-1/note", {
		text: "Too late.",
		session: 1,
	});

	assert.equal(answer.status, 409);
});

test("a live session is not told it came back", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/briefing?session=1");

	assert.equal("cameBack" in answer.body, false);
});

test("a dead session that calls again gets its claim back and is told so", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await portal.get("/projects/AP/briefing?session=1");

	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
	assert.deepEqual(answer.body.briefing.claims, [
		{ id: "AP-1", kind: "task", title: "The first task", heldBy: 1 },
	]);
});

test("a dead session whose work item was taken is told it did not get it back", async () => {
	const portal = await portalWithSession1Dead();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	const answer = await portal.get("/projects/AP/sessions?session=1");

	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: false });
});

test("a dead session that held nothing is told it came back, with nothing more", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await portal.get("/projects/AP/items?session=2");

	assert.deepEqual(answer.body.cameBack, {});
});

test("a dead session is told it came back on a refusal too", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await portal.post("/projects/AP/items/AP-1/finish", {
		session: 1,
		cause: "AP-2",
	});

	assert.equal(answer.status, 400);
	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
});

test("a dead session can finish the work item it held", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await portal.post("/projects/AP/items/AP-1/finish", {
		session: 1,
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "done");
	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
});

test("a dead session can hand off the work item it held as done", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		itemsDone: [{ item: "AP-1" }],
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
});

test("reading a session by its address is not a sign of life of it", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});
