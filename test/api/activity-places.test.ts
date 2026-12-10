import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";
import {
	commitId,
	main,
	originMain,
	sendState,
	stateCommit,
} from "./repository-states.ts";

// Where the work item of an entry of the activity and of a live session is
// now: the slice and the epic it is in.

const SLICE = { number: 1, title: "The figures of quality" };
const EPIC = { number: 1, title: "What the portal measures" };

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

// The same, with AP-1 in slice 1 and epic 1 and held by session 1.
async function portalWithPlacedClaim(): Promise<Portal> {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-1", { epic: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

async function activityOf(portal: Portal) {
	return (await portal.get("/projects/AP/activity")).body;
}

type Answered = { readonly [key: string]: unknown };

// Of an entry or a session, the keys of a place it has.
function keysOfPlace(answered: Answered, keys: readonly string[]): string[] {
	return keys.filter((key) => key in answered);
}

test("an entry of the activity's feed answers the slice and the epic its work item is in", async () => {
	const portal = await portalWithPlacedClaim();

	const { feed } = await activityOf(portal);

	const claim = feed.find(({ what }: Answered) => what === "item-claimed");
	assert.deepEqual([claim.itemSlice, claim.itemEpic], [SLICE, EPIC]);
});

test("a live session answers the slice and the epic of the work item it holds", async () => {
	const portal = await portalWithPlacedClaim();

	const { sessions } = await activityOf(portal);

	assert.deepEqual([sessions[0].slice, sessions[0].epic], [SLICE, EPIC]);
});

test("a live session keeps its work item whole, with the numbers of its slice and its epic", async () => {
	const portal = await portalWithPlacedClaim();

	const { sessions } = await activityOf(portal);

	assert.deepEqual([sessions[0].item.slice, sessions[0].item.epic], [1, 1]);
});

test("a live session whose work item is in a slice alone has no epic", async () => {
	const portal = await portalWithGroups();
	await place(portal, "AP-1", { slice: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { sessions } = await activityOf(portal);

	assert.deepEqual(keysOfPlace(sessions[0], ["slice", "epic"]), ["slice"]);
});

test("a live session whose work item is in neither has no slice and no epic", async () => {
	const portal = await portalWithGroups();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { sessions } = await activityOf(portal);

	assert.equal(sessions[0].item.id, "AP-1");
	assert.deepEqual(keysOfPlace(sessions[0], ["slice", "epic"]), []);
});

test("a live session that holds nothing has no slice and no epic", async () => {
	const portal = await portalWithPlacedClaim();

	const { sessions } = await activityOf(portal);

	assert.deepEqual(Object.keys(sessions[1]), [
		"session",
		"humanSpokeAt",
		"runs",
	]);
});

test("the project's answer gives the same session no slice and no epic", async () => {
	const portal = await portalWithPlacedClaim();

	const { body } = await portal.get("/projects/AP");

	assert.equal(body.sessions[0].item.id, "AP-1");
	assert.deepEqual(keysOfPlace(body.sessions[0], ["slice", "epic"]), []);
});

test("a session found dead that held a work item in a slice and an epic is answered as before", async () => {
	const portal = await portalWithPlacedClaim();
	portal.atMinute(40);

	const { deadSessions } = await activityOf(portal);

	assert.deepEqual(deadSessions[0], {
		session: 1,
		lastSignOfLife: "2026-12-04T12:00:00Z",
		item: { id: "AP-1", kind: "task", title: "The first task" },
	});
});

test("the entries of commits and pushes have no slice and no epic, though the commit names a work item that has both", async () => {
	const portal = await portalWithPlacedClaim();
	const [c1, c2] = [commitId("c1"), commitId("c2")];
	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1], { message: "AP-1: a change" })],
		[main(c2), originMain(c1)],
	);
	await sendState(portal, [], [main(c2), originMain(c2)]);

	const { feed } = await activityOf(portal);

	const entries = feed.filter(({ what }: Answered) =>
		["commit-recorded", "commits-arrived-pushed", "push-recorded"].includes(
			`${what}`,
		),
	);
	assert.deepEqual(
		entries.map(({ what, items }: Answered) => [what, items]),
		[
			["push-recorded", undefined],
			["commit-recorded", ["AP-1"]],
			["commits-arrived-pushed", undefined],
		],
	);
	for (const entry of entries) {
		assert.deepEqual(keysOfPlace(entry, ["itemSlice", "itemEpic"]), []);
	}
});
