import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handOffSessionOfAP,
	portalWithTwoProjects,
} from "./all-projects-portal.ts";
import { eventKinds, Portal, task } from "./portal.ts";

// The work items held and the newest entries of the feeds of every project,
// as the activity of all projects answers them. AP's session 1 holds AP-1;
// XY's session 1 holds nothing. The clock stands still, so every entry made
// after the portal is set up is of one instant.

const ACTIVITY = "/activity";

type Entry = Record<string, unknown>;

async function activityOf(portal: Portal) {
	return (await portal.get(ACTIVITY)).body;
}

async function projectActivityOf(portal: Portal, project: string) {
	return (await portal.get(`/projects/${project}/activity`)).body;
}

// XY gets XY-1, which its session 1 claims.
async function claimInXY(portal: Portal): Promise<void> {
	await portal.post("/projects/XY/items", task("A task of XY"));
	await portal.post("/projects/XY/items/XY-1/claim", { session: 1 });
}

// So many work items created in the project, one entry of its feed each.
async function createItems(
	portal: Portal,
	project: string,
	count: number,
): Promise<void> {
	for (let made = 1; made <= count; made++) {
		await portal.post(`/projects/${project}/items`, task(`Task ${made}`));
	}
}

// Each entry by its project, what happened and its work item.
function placesOf(entries: readonly Entry[]): string[] {
	return entries.map(
		({ project, what, item }) => `${project} ${what} ${item ?? ""}`,
	);
}

// The address

test("work and feed are keys of the answer after questions, in that order", async () => {
	const portal = await portalWithTwoProjects();

	const keys = Object.keys(await activityOf(portal));

	assert.deepEqual(keys.slice(keys.indexOf("questions")), [
		"questions",
		"work",
		"feed",
	]);
});

test("with no project, work and feed are empty lists", async () => {
	const { work, feed } = await activityOf(new Portal());

	assert.deepEqual([work, feed], [[], []]);
});

test("reading the work and the feed adds no event", async () => {
	const portal = await portalWithTwoProjects();
	const before = await eventKinds(portal, "AP");

	await portal.get(ACTIVITY);

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

// work

test("a held work item is its project's entry under way, key for key, with the project as its first key", async () => {
	const portal = await portalWithTwoProjects();

	const [workItem] = (await activityOf(portal)).work;

	const [ofProject] = (await projectActivityOf(portal, "AP")).work.started;
	assert.deepEqual(workItem, { project: "AP", ...ofProject });
	assert.deepEqual(Object.keys(workItem), [
		"project",
		...Object.keys(ofProject),
	]);
});

test("a started work item that no session holds is in no entry", async () => {
	const portal = await portalWithTwoProjects();
	await handOffSessionOfAP(portal);

	const { work } = await activityOf(portal);

	const { started } = (await projectActivityOf(portal, "AP")).work;
	assert.deepEqual([work, started.map(({ id }: Entry) => id)], [[], ["AP-1"]]);
});

test("with no work item held, work is an empty list", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	assert.deepEqual((await activityOf(portal)).work, []);
});

test("the held work items stand in the order of the projects, and inside one by the number of the session that holds each", async () => {
	const portal = await portalWithTwoProjects();
	await claimInXY(portal);
	await portal.post("/projects/AP/items", task("Another task of AP"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items/AP-1/release", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const { work } = await activityOf(portal);

	assert.deepEqual(
		work.map(({ project, id, heldBy }: Entry) => `${project} ${id} ${heldBy}`),
		["AP AP-2 1", "AP AP-1 2", "XY XY-1 1"],
	);
});

test("a held work item of the second project whose session waits has the question that is among the questions", async () => {
	const portal = await portalWithTwoProjects();
	await claimInXY(portal);
	await portal.post("/projects/XY/questions", {
		session: 1,
		text: "Which?",
		options: ["A", "B"],
	});

	const { work, questions } = await activityOf(portal);

	const ofXY = work.find(({ project }: Entry) => project === "XY");
	const [waiting] = questions;
	assert.deepEqual(
		[ofXY.question, waiting.project],
		[{ number: waiting.number, askedAt: waiting.askedAt }, "XY"],
	);
});

// feed

test("an entry of the feed is its project's entry, key for key, with the project as its first key", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "all projects",
	});

	const { feed } = await activityOf(portal);

	const [ofProject] = (await projectActivityOf(portal, "AP")).feed;
	assert.deepEqual(feed[0], { project: "AP", ...ofProject });
	assert.deepEqual(Object.keys(feed[0]), [
		"project",
		...Object.keys(ofProject),
	]);
});

test("the feed is newest first, across the projects", async () => {
	const portal = await portalWithTwoProjects();
	portal.atTimeAfterNoon({ hours: 28, minutes: 13 });
	await createItems(portal, "XY", 1);
	portal.atTimeAfterNoon({ hours: 28, minutes: 14 });
	await createItems(portal, "AP", 1);

	const { feed } = await activityOf(portal);

	assert.deepEqual(placesOf(feed.slice(0, 2)), [
		"AP item-created AP-2",
		"XY item-created XY-1",
	]);
});

test("of two entries of one instant in two projects, the project created first comes first", async () => {
	const portal = await portalWithTwoProjects();
	portal.atTimeAfterNoon({ hours: 28, minutes: 13 });
	await createItems(portal, "XY", 1);
	await createItems(portal, "AP", 1);

	const { feed } = await activityOf(portal);

	assert.deepEqual(placesOf(feed.slice(0, 2)), [
		"AP item-created AP-2",
		"XY item-created XY-1",
	]);
});

test("two entries of one instant in one project keep the order of their project's feed", async () => {
	const portal = await portalWithTwoProjects();
	portal.atTimeAfterNoon({ hours: 28, minutes: 13 });
	await createItems(portal, "AP", 3);

	const { feed } = await activityOf(portal);

	const ofProject = (await projectActivityOf(portal, "AP")).feed;
	const newest = feed
		.slice(0, 3)
		.map(({ project: _, ...entry }: Entry) => entry);
	assert.deepEqual(newest, ofProject.slice(0, 3));
});

test("with more than 20 entries in all, the feed has the 20 newest, across the projects", async () => {
	const portal = await portalWithTwoProjects();
	portal.atTimeAfterNoon({ hours: 28, minutes: 13 });
	await createItems(portal, "XY", 12);
	portal.atTimeAfterNoon({ hours: 28, minutes: 14 });
	await createItems(portal, "AP", 12);

	const { feed } = await activityOf(portal);

	const projects = feed.map(({ project }: Entry) => project);
	assert.deepEqual(projects, [...Array(12).fill("AP"), ...Array(8).fill("XY")]);
	assert.deepEqual(placesOf(feed.slice(11, 13)), [
		"AP item-created AP-2",
		"XY item-created XY-12",
	]);
});

test("with fewer than 20 entries in all, the feed has them all", async () => {
	const portal = await portalWithTwoProjects();

	const { feed } = await activityOf(portal);

	const ofAP = (await projectActivityOf(portal, "AP")).feed;
	const ofXY = (await projectActivityOf(portal, "XY")).feed;
	assert.equal(feed.length, ofAP.length + ofXY.length);
	assert.equal(feed.length < 20, true);
});
