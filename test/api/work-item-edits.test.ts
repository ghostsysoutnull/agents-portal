import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";

const EDIT_OF_AP_1 = "/projects/AP/items/AP-1/edit";

// The events of AP added since the given count, as kind and actor.
async function eventsSince(
	portal: Portal,
	count: number,
): Promise<{ kind: string; actor: object }[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events
		.slice(count)
		.map(({ kind, actor }: { kind: string; actor: object }) => ({
			kind,
			actor,
		}));
}

test("an edit of the title answers with the work item as it is now", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EDIT_OF_AP_1, { title: "A new title" });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-1",
				kind: "task",
				title: "A new title",
				description: "",
				status: "open",
			},
		},
	});
});

test("an edit of the description changes the description", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.post(EDIT_OF_AP_1, {
		description: "Said again.",
	});

	assert.equal(body.item.description, "Said again.");
});

test("an edit of the kind changes the kind", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.post(EDIT_OF_AP_1, { kind: "feature" });

	assert.equal(body.item.kind, "feature");
});

test("a body that names none of the three is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post(EDIT_OF_AP_1, { session: 1 });

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /title, description and kind/);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a body that holds only unknown fields is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EDIT_OF_AP_1, { status: "done" });

	assert.equal(answer.status, 400);
});

test("a field the address does not know is ignored", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EDIT_OF_AP_1, {
		title: "Edited",
		status: "done",
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "open");
});

test("an empty title is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EDIT_OF_AP_1, { title: "" });

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"title"/);
});

test("a title with a line break is refused, and the work item stays as it was", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post(EDIT_OF_AP_1, { title: "Two\r\nlines" });

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"title".*one line/);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("an empty description is taken", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(EDIT_OF_AP_1, { description: "Something." });

	const { body } = await portal.post(EDIT_OF_AP_1, { description: "" });

	assert.equal(body.item.description, "");
});

test("a kind the record does not know is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(EDIT_OF_AP_1, { kind: "chore" });

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"kind"/);
});

test("an edit of a work item that does not exist is refused as not found", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/AP-9/edit", {
		title: "Of nothing",
	});

	assert.equal(answer.status, 404);
});

test("an edit of a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/XY-1/edit", {
		title: "Not here",
	});

	assert.equal(answer.status, 404);
	const { body } = await portal.get("/projects/XY/items/XY-1");
	assert.equal(body.item.title, "A task of XY");
});

test("an edit with a session is made by that session, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	await portal.post(EDIT_OF_AP_1, { title: "By a session", session: 2 });

	const bySessionTwo = { kind: "session", session: 2 };
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionTwo },
		{ kind: "item-edited", actor: bySessionTwo },
	]);
});

test("an edit without a session is made by an API caller", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	await portal.post(EDIT_OF_AP_1, { title: "By an API caller" });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "item-edited", actor: { kind: "api" } },
	]);
});

test("an edit in which nothing differs answers with the work item and adds no edit", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	const answer = await portal.post(EDIT_OF_AP_1, {
		title: "The first task",
		kind: "task",
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.title, "The first task");
	assert.deepEqual(await eventsSince(portal, before), []);
});

test("an edit in which nothing differs is still the sign of life of its session", async () => {
	const portal = await portalWithTwoSessions();
	const before = (await eventKinds(portal, "AP")).length;

	await portal.post(EDIT_OF_AP_1, { title: "The first task", session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: { kind: "session", session: 1 } },
	]);
});

test("a work item another session holds can be edited and stays held", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post(EDIT_OF_AP_1, {
		title: "Edited while held",
		session: 2,
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "started");
	const { body } = await portal.get("/projects/AP/briefing");
	assert.deepEqual(body.briefing.claims, [
		{ id: "AP-1", kind: "task", title: "Edited while held", heldBy: 1 },
	]);
});

test("a done work item can be edited and stays done", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const answer = await portal.post(EDIT_OF_AP_1, { title: "Edited when done" });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "done");
});

test("the work item's history has the edit with its new values", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);

	await portal.post(EDIT_OF_AP_1, {
		kind: "feature",
		title: "The first task",
		description: "Now with a description.",
		session: 1,
	});

	const { body } = await portal.get("/projects/AP/items/AP-1");
	const edits = body.history.filter(
		(event: { kind: string }) => event.kind === "item-edited",
	);
	assert.deepEqual(
		edits.map(({ at, actor, details }: Record<string, unknown>) => ({
			at,
			actor,
			details,
		})),
		[
			{
				at: "2026-12-04T12:05:00Z",
				actor: { kind: "session", session: 1 },
				details: {
					item: "AP-1",
					kind: "feature",
					description: "Now with a description.",
				},
			},
		],
	);
});

test("the activity's feed has the edit with what it changed", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);

	await portal.post(EDIT_OF_AP_1, {
		kind: "feature",
		description: "Now with a description.",
		session: 1,
	});

	const { body } = await portal.get("/projects/AP/activity");
	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:05:00Z",
		what: "item-edited",
		session: 1,
		item: "AP-1",
		itemTitle: "The first task",
		changed: ["description", "kind"],
	});
});
