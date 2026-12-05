import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections, Portal, portalWithTwoSessions } from "./portal.ts";

test("a lead answers with the session's number and the briefing", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: "abc-123",
	});

	assert.equal(answer.body.session, 1);
	assert.deepEqual(answer.body.briefing, {
		deadSessions: [],
		claims: [],
		startedItems: [],
		openItems: [],
		openItemsNotShown: 0,
	});
});

test("a lead without the agent's name is refused", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects/AP/lead", {});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"agent"/);
});

test("a lead on a project that does not exist is answered with the projects that exist", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects/APP/lead", {
		agent: "Claude Code",
	});

	assert.equal(answer.status, 404);
	assert.deepEqual(answer.body.projects, [
		{ key: "AP", name: "Agents Portal" },
	]);
});

test("the sessions of a project are listed", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/sessions");

	assert.deepEqual(
		answer.body.sessions.map((session: { number: number }) => session.number),
		[1, 2],
	);
});

test("a session is read with the work item it holds now", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.equal(answer.body.session.state, "live");
	assert.equal(answer.body.item.id, "AP-2");
	assert.equal("handoff" in answer.body, false);
});

test("a session that has handed off is read with its handoff", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.equal(answer.body.session.state, "ended");
	assert.equal(answer.body.handoff.learned, "What was learned.");
	assert.equal("item" in answer.body, false);
});

test("a session that does not exist is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/sessions/9");

	assert.equal(answer.status, 404);
});

test("a session number that is not a number is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/sessions/one");

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"session"/);
});

test("a handoff answers with the handoff and marks its items done", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		itemsDone: [{ item: "AP-1" }],
		itemsLeft: [{ item: "AP-2", text: "Not begun." }],
	});

	assert.equal(answer.body.handoff.session, 1);
	assert.equal(answer.body.handoff.done, "What was done.");
	const { body } = await portal.get("/projects/AP/items/AP-1");
	assert.equal(body.item.status, "done");
});

test("a handoff with a section that is too long is refused as input that does not fit", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		learned: "x".repeat(1001),
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"learned"/);
});

test("a handoff that marks done a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		itemsDone: [{ item: "XY-1" }],
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no work item XY-1/);
});

test("a handoff that leaves a note on a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		itemsLeft: [{ item: "XY-1", text: "Not mine." }],
	});

	assert.equal(answer.status, 404);
});

test("a handoff without its sections is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/handoff", {
		done: "What was done.",
	});

	assert.equal(answer.status, 400);
});

test("a second handoff by the same session is refused because it has ended", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(
		"/projects/AP/sessions/1/handoff",
		handoffSections(),
	);

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /take the lead again/);
});
