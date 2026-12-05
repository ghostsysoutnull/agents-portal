import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, portalWithTwoSessions, task } from "./portal.ts";

const defect = { kind: "defect", title: "A defect", description: "" };

test("a work item created without a session is answered with its notes, and done by an API caller", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", task("A third task"));

	assert.deepEqual(answer.body, {
		item: {
			id: "AP-3",
			kind: "task",
			title: "A third task",
			description: "",
			status: "open",
		},
		notes: [],
	});
	const { body } = await portal.get("/projects/AP/items/AP-3");
	assert.deepEqual(body.history[0].actor, { kind: "api" });
});

test("a work item created with a session is done by that session", async () => {
	const portal = await portalWithTwoSessions();

	await portal.post("/projects/AP/items", { ...task("Mine"), session: 1 });

	const { body } = await portal.get("/projects/AP/items/AP-3");
	assert.deepEqual(body.history[0].actor, { kind: "session", session: 1 });
});

test("a work item is created and claimed in one step", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", {
		...task("Found on the way"),
		session: 1,
		claim: true,
	});

	assert.equal(answer.body.item.status, "started");
	const { body } = await portal.get("/projects/AP/briefing");
	assert.deepEqual(body.briefing.claims, [
		{ id: "AP-3", kind: "task", title: "Found on the way", heldBy: 1 },
	]);
});

test("a claim in one step without a session is refused, and creates nothing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", {
		...task("Nobody's"),
		claim: true,
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"session"/);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});

test("a title with a line break is refused, and creates nothing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", task("Two\nlines"));

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"title".*one line/);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});

test("a title with a carriage return is refused in a claim in one step, and creates nothing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", {
		...task("Two\rlines"),
		session: 1,
		claim: true,
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"title".*one line/);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});

test("a work item of a kind the record does not know is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items", {
		...task("An epic"),
		kind: "epic",
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"kind"/);
});

test("work items are narrowed by kind and by status", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", defect);
	await portal.post("/projects/AP/items", defect);
	await portal.post("/projects/AP/items/AP-4/claim", { session: 1 });

	const answer = await portal.get("/projects/AP/items?kind=defect&status=open");

	assert.deepEqual(
		answer.body.items.map((item: { id: string }) => item.id),
		["AP-3"],
	);
});

test("a status the record does not know is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/items?status=lost");

	assert.equal(answer.status, 400);
});

test("a claim answers with the work item and its notes", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "Look here." });

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
	});

	assert.equal(answer.body.item.status, "started");
	assert.deepEqual(
		answer.body.notes.map((note: { text: string }) => note.text),
		["Look here."],
	);
});

test("a claim on a held work item is refused with the session that holds it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 2,
	});

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /held by session 1/);
});

test("a claim without its session is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"session"/);
});

test("a claim for a session that does not exist is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a claim on a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/XY-1/claim", {
		session: 1,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no work item XY-1/);
	assert.deepEqual(await eventKinds(portal, "XY"), [
		"project-created",
		"item-created",
	]);
});

test("a work item of another project is not read through this project", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/items/XY-1");

	assert.equal(answer.status, 404);
});

test("a work item in a project that does not exist is answered with the projects that exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/ZZ/items/ZZ-1");

	assert.equal(answer.status, 404);
	assert.equal(answer.body.projects.length, 2);
});

test("a finish answers with the work item done, and keeps the closing note", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post("/projects/AP/items/AP-1/finish", {
		session: 1,
		closingNote: "All of it.",
	});

	assert.equal(answer.body.item.status, "done");
	const { body } = await portal.get("/projects/AP/items/AP-1");
	assert.deepEqual(
		body.notes.map((note: { text: string }) => note.text),
		["All of it."],
	);
});

test("a finish by a session that does not hold the work item is refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post("/projects/AP/items/AP-1/finish", {
		session: 2,
	});

	assert.equal(answer.status, 409);
});

test("a finish of a defect that states no cause is refused as input that does not fit", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...defect,
		session: 1,
		claim: true,
	});

	const answer = await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /is a defect/);
});

test("a finish of a defect with a cause in another project is refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...defect,
		session: 1,
		claim: true,
	});

	const answer = await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "XY-1",
	});

	assert.equal(answer.status, 400);
	assert.equal(
		(await portal.get("/projects/AP/items/AP-3")).body.item.status,
		"started",
	);
});

test("a finish of a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/XY-1/finish", {
		session: 1,
	});

	assert.equal(answer.status, 404);
});

test("a note without a session is added by an API caller", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/AP-1/note", {
		text: "A remark.",
	});

	assert.equal(answer.body.item.id, "AP-1");
	assert.deepEqual(answer.body.notes[0].actor, { kind: "api" });
});

test("a note with a session is added by that session", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/AP-1/note", {
		text: "A remark.",
		session: 2,
	});

	assert.deepEqual(answer.body.notes[0].actor, { kind: "session", session: 2 });
});

test("a note on a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/XY-1/note", {
		text: "A remark.",
	});

	assert.equal(answer.status, 404);
	assert.deepEqual(await eventKinds(portal, "XY"), [
		"project-created",
		"item-created",
	]);
});

test("a work item is read with its notes, its history and the defects it caused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "A remark." });
	await portal.post("/projects/AP/items", {
		...defect,
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal(body.item.id, "AP-1");
	assert.deepEqual(
		body.notes.map((note: { text: string }) => note.text),
		["A remark."],
	);
	assert.deepEqual(
		body.history.map((event: { kind: string }) => event.kind),
		["item-created", "note-added", "cause-recorded"],
	);
	assert.deepEqual(
		body.defectsCaused.map((item: { id: string }) => item.id),
		["AP-3"],
	);
	assert.equal("cause" in body, false);
});

test("a defect is read with the work item that caused it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...defect,
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});

	const { body } = await portal.get("/projects/AP/items/AP-3");

	assert.equal(body.item.cause, "AP-1");
	assert.equal(body.cause.title, "The first task");
});

test("a work item is read as of the time of the answer", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(7);

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal(body.asOf, "2026-12-04T12:07:00Z");
});

test("a work item is read with its claims, each without the work item", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(body.claims, [
		{
			session: 1,
			beganAt: "2026-12-04T12:00:00Z",
			endedAt: "2026-12-04T12:05:00Z",
		},
		{ session: 2, beganAt: "2026-12-04T12:05:00Z" },
	]);
});

test("a claim still held has no end in the answer", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal("endedAt" in body.claims[0], false);
});

test("a defect whose cause was done before it was created has its life in its time", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	portal.atMinute(30);
	await portal.post("/projects/AP/items", {
		...defect,
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});

	const { body } = await portal.get("/projects/AP/items/AP-3");

	assert.equal(body.time.livedMs, 30 * 60_000);
});

test("a work item with no life has no livedMs in its time", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal("livedMs" in body.time, false);
});
