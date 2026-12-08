import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

// What the activity says of the work: the work items under way, those
// finished today and how many are open.

const SILENCE_LIMIT_MINUTES = 30;

// From noon to 23:00 of the day before.
const MINUTES_TO_THE_DAY_BEFORE = -13 * 60;

const SLICE = { number: 1, title: "The figures of quality" };
const EPIC = { number: 1, title: "What the portal measures" };

type Answered = { readonly [key: string]: unknown };

async function workOf(portal: Portal) {
	return (await portal.get("/projects/AP/activity")).body.work;
}

async function claim(portal: Portal, item: string, session: number) {
	await portal.post(`/projects/AP/items/${item}/claim`, { session });
}

async function finish(portal: Portal, item: string, session: number) {
	await claim(portal, item, session);
	await portal.post(`/projects/AP/items/${item}/finish`, { session });
}

// The portal of portalWithTwoSessions with AP's slice 1 and epic 1.
async function portalWithGroups(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/slices", {
		title: SLICE.title,
		description: "",
	});
	await portal.post("/projects/AP/epics", {
		title: EPIC.title,
		description: "",
	});
	return portal;
}

async function place(portal: Portal, item: string, where: object) {
	await portal.post(`/projects/AP/items/${item}/place`, where);
}

function idsOf(workItems: readonly Answered[]): unknown[] {
	return workItems.map(({ id }) => id);
}

test("a project with no work item answers its work empty", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects", { key: "EM", name: "Empty" });

	const { body } = await portal.get("/projects/EM/activity");

	assert.deepEqual(body.work, { started: [], doneToday: [], open: 0 });
});

test("a started work item a session holds has who holds it, since when, and its last entry", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await claim(portal, "AP-1", 1);

	const { started } = await workOf(portal);

	assert.deepEqual(started, [
		{
			id: "AP-1",
			kind: "task",
			title: "The first task",
			heldBy: 1,
			heldSince: "2026-12-04T12:05:00Z",
			last: {
				at: "2026-12-04T12:05:00Z",
				what: "item-claimed",
				session: 1,
				item: "AP-1",
				itemTitle: "The first task",
			},
		},
	]);
});

test("a started work item in a slice and an epic has both, by number and title", async () => {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-1", { epic: 1 });
	await claim(portal, "AP-1", 1);

	const [started] = (await workOf(portal)).started;

	assert.deepEqual([started.slice, started.epic], [SLICE, EPIC]);
});

test("the last entry of a work item just placed in a slice has the slice and its title", async () => {
	const portal = await portalWithGroups();
	await claim(portal, "AP-1", 1);
	await place(portal, "AP-1", { slice: 1, session: 1 });

	const [started] = (await workOf(portal)).started;

	assert.deepEqual(
		[started.last.slice, started.last.sliceTitle],
		[1, SLICE.title],
	);
});

test("the last entry of a work item just placed in an epic has the epic and its title", async () => {
	const portal = await portalWithGroups();
	await claim(portal, "AP-1", 1);
	await place(portal, "AP-1", { epic: 1, session: 1 });

	const [started] = (await workOf(portal)).started;

	assert.deepEqual(
		[started.last.epic, started.last.epicTitle],
		[1, EPIC.title],
	);
});

test("a started work item in a slice alone has no epic", async () => {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await claim(portal, "AP-1", 1);

	const [started] = (await workOf(portal)).started;

	assert.deepEqual([started.slice, "epic" in started], [SLICE, false]);
});

test("a started work item in neither has neither key", async () => {
	const portal = await portalWithGroups();
	await claim(portal, "AP-1", 1);

	const [started] = (await workOf(portal)).started;

	assert.equal("slice" in started || "epic" in started, false);
});

test("a work item whose session handed off is held by no one, and keeps its last entry", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const [started] = (await workOf(portal)).started;

	assert.deepEqual(
		["heldBy" in started, "heldSince" in started, started.last.what],
		[false, false, "item-claimed"],
	);
});

test("a work item whose session was found dead is held by no one", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES + 1);

	const [started] = (await workOf(portal)).started;

	assert.equal("heldBy" in started || "heldSince" in started, false);
});

test("a work item a session got back is held since the new claim", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES + 1);
	await portal.get("/projects/AP/briefing?session=1");

	const [started] = (await workOf(portal)).started;

	assert.deepEqual(
		[started.heldBy, started.heldSince],
		[1, "2026-12-04T12:31:00Z"],
	);
});

test("the held work items are in the order of their sessions, then those not held", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await claim(portal, "AP-1", 3);
	await portal.post("/projects/AP/sessions/3/handoff", handoffSections());
	await claim(portal, "AP-3", 1);
	await claim(portal, "AP-2", 2);

	const { started } = await workOf(portal);

	assert.deepEqual(idsOf(started), ["AP-3", "AP-2", "AP-1"]);
});

test("an open, a done and an archived work item are not under way", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await finish(portal, "AP-1", 1);
	await claim(portal, "AP-3", 2);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	await portal.post("/projects/AP/items/AP-3/archive", {});

	const { started } = await workOf(portal);

	assert.deepEqual(started, []);
});

test("a work item done today is answered with when, its slice and its epic", async () => {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-1", { epic: 1 });
	portal.atMinute(5);
	await finish(portal, "AP-1", 1);

	const { doneToday } = await workOf(portal);

	assert.deepEqual(doneToday, [
		{
			id: "AP-1",
			kind: "task",
			title: "The first task",
			slice: SLICE,
			epic: EPIC,
			doneAt: "2026-12-04T12:05:00Z",
		},
	]);
});

test("a work item done the day before is not done today", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(MINUTES_TO_THE_DAY_BEFORE);
	await finish(portal, "AP-1", 1);
	portal.atMinute(0);

	const { doneToday } = await workOf(portal);

	assert.deepEqual(doneToday, []);
});

test("the open work items are counted, and an archived one is not", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await portal.post("/projects/AP/items", task("The fourth task"));
	await claim(portal, "AP-1", 1);
	await portal.post("/projects/AP/items/AP-4/archive", {});

	const { open } = await workOf(portal);

	assert.equal(open, 2);
});

test("the activity of a project that does not exist is still refused as not found", async () => {
	const portal = await portalWithTwoSessions();

	const { status } = await portal.get("/projects/NOPE/activity");

	assert.equal(status, 404);
});

test("reading the work adds no event", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	const before = await eventKinds(portal, "AP");

	await workOf(portal);

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("the Project page's started work items stay as they were, with the slice as a number", async () => {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await claim(portal, "AP-1", 1);

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.startedItems, [
		{ id: "AP-1", kind: "task", title: "The first task", heldBy: 1, slice: 1 },
	]);
});

test("the feed of the activity is the same, read before and after the work", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await portal.post("/projects/AP/items/AP-2/note", { text: "A remark." });
	const before = (await portal.get("/projects/AP/activity")).body.feed;

	const { feed } = (await portal.get("/projects/AP/activity")).body;

	assert.deepEqual(feed, before);
});
