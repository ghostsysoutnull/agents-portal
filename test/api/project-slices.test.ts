import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions, task } from "./portal.ts";

const SLICES = "/projects/AP/slices";

// The portal of portalWithTwoSessions, with the slices 1 and 2 of AP, and
// AP-1 placed in slice 2.
async function portalWithSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(SLICES, {
		title: "You see the first thing",
		description: "Why.",
	});
	await portal.post(SLICES, {
		title: "You see the second thing",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	return portal;
}

test("a project is answered with its slices in their order, each with how far it is and no description", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/slice-order", { slices: [2, 1] });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.slices, [
		{
			number: 2,
			title: "You see the second thing",
			state: "open",
			counts: { open: 1, started: 0, done: 0 },
		},
		{
			number: 1,
			title: "You see the first thing",
			state: "open",
			counts: { open: 0, started: 0, done: 0 },
		},
	]);
});

test("a project with no slices is answered with an empty list of slices", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.slices, []);
});

test("an open work item of a project's answer has its slice, and one in no slice has none", async () => {
	const portal = await portalWithSlices();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.openItems, [
		{ id: "AP-1", kind: "task", title: "The first task", slice: 2 },
		{ id: "AP-2", kind: "task", title: "The second task" },
	]);
});

test("a started work item of a project's answer has its slice beside who holds it", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.startedItems, [
		{ id: "AP-1", kind: "task", title: "The first task", heldBy: 1, slice: 2 },
	]);
});

test("a recently done work item of a project's answer has its slice", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.equal(body.recentlyDone[0].slice, 2);
});

test("placing work items in slices does not change the order of the open ones", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/items", task("The third task"));
	await portal.post("/projects/AP/items/AP-3/place", { slice: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(
		body.openItems.map(({ id }: { id: string }) => id),
		["AP-1", "AP-2", "AP-3"],
	);
});

test("the briefing's work items stay without their slice", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/items/AP-2/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP/briefing");

	assert.deepEqual(
		[body.briefing.startedItems, body.briefing.claims, body.briefing.openItems],
		[
			[{ id: "AP-1", kind: "task", title: "The first task" }],
			[{ id: "AP-1", kind: "task", title: "The first task", heldBy: 1 }],
			[{ id: "AP-2", kind: "task", title: "The second task" }],
		],
	);
});

test("the briefing of a lead names no slice", async () => {
	const portal = await portalWithSlices();

	const { body } = await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
	});

	assert.doesNotMatch(JSON.stringify(body.briefing), /slice/);
});

test("a slice is answered as of the time of the answer", async () => {
	const portal = await portalWithSlices();
	portal.atMinute(3);

	const { body } = await portal.get(`${SLICES}/2`);

	assert.equal(body.asOf, "2026-12-04T12:03:00Z");
});
