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

const [c1, c2, c3] = [commitId("c1"), commitId("c2"), commitId("c3")];

const firstTask = { id: "AP-1", kind: "task", title: "The first task" };

// Session 1 claims AP-1 at noon. At 12:05 AP has c1, which names AP-1 and was
// made at 12:01, and c2 after it, which names no work item, both on main.
async function portalWithTwoCommits(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);
	await sendState(
		portal,
		[
			stateCommit(c1, [], {
				message: "AP-1: a change",
				at: "2026-12-04T12:01:00Z",
			}),
			stateCommit(c2, [c1], {
				message: "AP-99: another",
				at: "2026-12-04T12:02:00Z",
			}),
		],
		[main(c2)],
	);
	return portal;
}

// Whether the JSON answered has the key anywhere in it.
function hasKey(body: object, key: string): boolean {
	return JSON.stringify(body).includes(`"${key}":`);
}

test("each commit is answered with its work items, its mark and its session, and not the ids it names", async () => {
	const portal = await portalWithTwoCommits();

	const { body } = await portal.get("/projects/AP/commits");

	const kept = { author: "Ada Lovelace", branch: { name: "main" } };
	assert.deepEqual(body.commits, [
		{
			id: c2,
			message: "AP-99: another",
			...kept,
			at: "2026-12-04T12:02:00Z",
			state: "not-pushed",
			workItems: [],
			namesNoWorkItem: true,
		},
		{
			id: c1,
			message: "AP-1: a change",
			...kept,
			at: "2026-12-04T12:01:00Z",
			state: "not-pushed",
			workItems: [firstTask],
			session: 1,
		},
	]);
});

test("a work item is answered with the commits that name it, oldest first, each as the commits are answered", async () => {
	const portal = await portalWithTwoCommits();
	portal.atMinute(6);
	await sendState(
		portal,
		[
			stateCommit(c3, [c2], {
				message: "AP-1: more",
				at: "2026-12-04T12:00:30Z",
			}),
		],
		[main(c3)],
	);
	const { body: all } = await portal.get("/projects/AP/commits");

	const { body } = await portal.get("/projects/AP/items/AP-1");

	const [, second, third] = all.commits;
	assert.deepEqual(
		body.commits.map((commit: { id: string }) => commit.id),
		[c3, c1],
	);
	assert.deepEqual(body.commits, [third, second]);
});

test("a work item no commit names is answered with no commits", async () => {
	const portal = await portalWithTwoCommits();

	const { body } = await portal.get("/projects/AP/items/AP-2");

	assert.deepEqual(body.commits, []);
});

test("the other addresses that answer a work item do not answer its commits", async () => {
	const portal = await portalWithTwoCommits();
	const item = "/projects/AP/items/AP-1";

	const answers = [
		await portal.get("/projects/AP/items"),
		await portal.post("/projects/AP/items/AP-2/claim", { session: 2 }),
		await portal.post(`${item}/note`, { text: "A note.", session: 1 }),
		await portal.post(`${item}/edit`, { title: "Renamed", session: 1 }),
		await portal.post(`${item}/finish`, { session: 1 }),
		await portal.get("/projects/AP/briefing"),
		await portal.get("/projects/AP"),
	];

	assert.deepEqual(
		answers.map(({ body }) => hasKey(body, "commits")),
		answers.map(() => false),
	);
});

test("a project is answered with its commits not pushed, in all and under each branch of the clone", async () => {
	const portal = await portalWithTwoCommits();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.commitsNotPushed, {
		count: 2,
		branches: [{ name: "main", count: 2 }],
	});
});

test("a project whose commits are all pushed answers none not pushed", async () => {
	const portal = await portalWithTwoCommits();
	await sendState(portal, [], [main(c2), originMain(c2)]);

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.commitsNotPushed, { count: 0, branches: [] });
});

test("a project with no commit is answered without commits not pushed", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP");

	assert.equal(hasKey(body, "commitsNotPushed"), false);
});

test("the list of projects does not answer commits not pushed", async () => {
	const portal = await portalWithTwoCommits();

	const { body } = await portal.get("/projects");

	assert.equal(hasKey(body, "commitsNotPushed"), false);
});

test("a state that pushes is answered as any state, with where the branches stand", async () => {
	const portal = await portalWithTwoCommits();

	const answer = await portal.post("/projects/AP/repository", {
		commits: [],
		branches: [main(c2), originMain(c2)],
	});

	assert.deepEqual(answer, {
		status: 200,
		body: { branches: [main(c2), originMain(c2)], notPushed: [], remotes: [] },
	});
});
