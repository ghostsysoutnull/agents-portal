import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions, task } from "./portal.ts";

const EPICS = "/projects/AP/epics";
const SLICES = "/projects/AP/slices";

// The portal of portalWithTwoSessions, with the open task AP-3 besides AP-1
// and AP-2, and the epics 1 to 3 and the slices 1 to 3 of AP.
async function portalWithEpicsAndSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	for (const name of ["first", "second", "third"]) {
		await portal.post(EPICS, { title: `The ${name} purpose`, description: "" });
		await portal.post(SLICES, {
			title: `You see the ${name} thing`,
			description: "Why.",
		});
	}
	return portal;
}

async function place(portal: Portal, item: string, placing: object) {
	await portal.post(`/projects/AP/items/${item}/place`, placing);
}

test("a project is answered with its epics in the order of their numbers, each with how far it is and no description", async () => {
	const portal = await portalWithEpicsAndSlices();
	await place(portal, "AP-1", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.epics.slice(0, 2), [
		{
			number: 1,
			title: "The first purpose",
			state: "open",
			counts: { open: 0, started: 0, done: 0 },
		},
		{
			number: 2,
			title: "The second purpose",
			state: "under-way",
			counts: { open: 0, started: 1, done: 0 },
		},
	]);
});

test("a project with no epics is answered with an empty list of epics", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.epics, []);
});

test("the work items of a project's lists name no epic", async () => {
	const portal = await portalWithEpicsAndSlices();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { epic: 2 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(
		[body.openItems[0], body.startedItems[0]],
		[
			{ id: "AP-1", kind: "task", title: "The first task" },
			{ id: "AP-2", kind: "task", title: "The second task", heldBy: 1 },
		],
	);
});

test("the recently done work items of a project's answer name no epic", async () => {
	const portal = await portalWithEpicsAndSlices();
	await place(portal, "AP-1", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(Object.keys(body.recentlyDone[0]), [
		"id",
		"kind",
		"title",
		"doneAt",
	]);
});

test("an epic is answered as of the time of the answer", async () => {
	const portal = await portalWithEpicsAndSlices();
	portal.atMinute(3);

	const { body } = await portal.get(`${EPICS}/2`);

	assert.equal(body.asOf, "2026-12-04T12:03:00Z");
});

test("an epic is answered with the slices its work items are in, in the slices' order, each once, by number and title", async () => {
	const portal = await portalWithEpicsAndSlices();
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		await place(portal, item, { epic: 2 });
	}
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-2", { slice: 3 });
	await place(portal, "AP-3", { slice: 1 });
	await portal.post("/projects/AP/slice-order", { slices: [3, 2, 1] });

	const { body } = await portal.get(`${EPICS}/2`);

	assert.deepEqual(body.slices, [
		{ number: 3, title: "You see the third thing" },
		{ number: 1, title: "You see the first thing" },
	]);
});

test("an epic whose work items are in no slice is answered with an empty list of slices", async () => {
	const portal = await portalWithEpicsAndSlices();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { slice: 1 });

	const { body } = await portal.get(`${EPICS}/2`);

	assert.deepEqual(body.slices, []);
});

test("a slice is answered with the epics its work items are in, in the order of their numbers, each once, by number and title", async () => {
	const portal = await portalWithEpicsAndSlices();
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		await place(portal, item, { slice: 2 });
	}
	await place(portal, "AP-1", { epic: 3 });
	await place(portal, "AP-2", { epic: 1 });
	await place(portal, "AP-3", { epic: 3 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(body.epics, [
		{ number: 1, title: "The first purpose" },
		{ number: 3, title: "The third purpose" },
	]);
});

test("a slice whose work items are in no epic is answered with an empty list of epics", async () => {
	const portal = await portalWithEpicsAndSlices();
	await place(portal, "AP-1", { slice: 2 });
	await place(portal, "AP-2", { epic: 1 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(body.epics, []);
});

test("a slice's answer has its time, the slice, its work items and their epics", async () => {
	const portal = await portalWithEpicsAndSlices();

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(Object.keys(body), ["asOf", "slice", "items", "epics"]);
});
