import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
} from "./portal.ts";

test("a created project is answered and listed", async () => {
	const portal = new Portal();

	const created = await portal.post("/projects", {
		key: "AP",
		name: "Agents Portal",
	});

	const agentsPortal = { key: "AP", name: "Agents Portal" };
	assert.deepEqual(created, { status: 200, body: { project: agentsPortal } });
	assert.deepEqual((await portal.get("/projects")).body, {
		projects: [agentsPortal],
	});
});

test("a project is created by an API caller", async () => {
	const portal = new Portal();

	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get("/projects/AP/events");
	assert.deepEqual(body.events[0].actor, { kind: "api" });
});

test("a project key that is not 2 to 10 capital letters and digits is refused", async () => {
	const portal = new Portal();

	for (const key of ["A", "ap", "1AP", "ABCDEFGHIJK", "A-P"]) {
		const answer = await portal.post("/projects", { key, name: "A name" });

		assert.equal(answer.status, 400, key);
		assert.match(answer.body.refusal, /"key"/);
	}
});

test("a project key of 10 capital letters and digits is let in", async () => {
	const portal = new Portal();

	const answer = await portal.post("/projects", {
		key: "A123456789",
		name: "A name",
	});

	assert.equal(answer.status, 200);
});

test("a project key that is taken is refused by the rule of the record", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.post("/projects", { key: "AP", name: "Again" });

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /key AP is taken/);
});

test("a project that does not exist is answered with the projects that exist", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.get("/projects/ZZ");

	assert.equal(answer.status, 404);
	assert.deepEqual(answer.body.projects, [
		{ key: "AP", name: "Agents Portal" },
	]);
});

test("a project is answered with counts of its work items by status", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.get("/projects/AP");

	assert.deepEqual(answer.body, {
		project: { key: "AP", name: "Agents Portal" },
		counts: { open: 1, started: 1, done: 0 },
	});
});

test("the briefing is read without opening a session", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/briefing");

	assert.deepEqual(
		answer.body.briefing.openItems.map((item: { id: string }) => item.id),
		["AP-1", "AP-2"],
	);
	assert.equal(
		(await portal.get("/projects/AP/sessions")).body.sessions.length,
		2,
	);
});

test("handoffs are listed newest first", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const answer = await portal.get("/projects/AP/handoffs");

	assert.deepEqual(
		answer.body.handoffs.map((handoff: { session: number }) => handoff.session),
		[2, 1],
	);
});

test("the log is read whole, oldest first, with its times as ISO text", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await portal.get("/projects/AP/events");

	assert.deepEqual(answer.body.events, [
		{
			sequence: 1,
			at: noon.toString(),
			project: "AP",
			actor: { kind: "api" },
			kind: "project-created",
			details: { name: "Agents Portal" },
		},
	]);
});

test("the log is read from a given time on", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.get(
		`/projects/AP/events?from=${noon.add({ minutes: 5 }).toString()}`,
	);

	assert.deepEqual(
		answer.body.events.map((event: { kind: string }) => event.kind),
		["session-seen", "item-claimed"],
	);
});

test("a time to read the log from that is not ISO text is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/events?from=yesterday");

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"from"/);
});

test("the log of a project that does not exist is refused", async () => {
	const portal = new Portal();

	const answer = await portal.get("/projects/ZZ/events");

	assert.equal(answer.status, 404);
	assert.deepEqual(answer.body.projects, []);
});

test("the log of one project leaves out the events of another", async () => {
	const portal = await portalWithTwoSessions();

	assert.deepEqual(await eventKinds(portal, "XY"), [
		"project-created",
		"item-created",
	]);
});
