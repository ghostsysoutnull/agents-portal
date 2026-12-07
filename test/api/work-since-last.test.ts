import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import {
	eventKinds,
	noon,
	Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const ADDRESS = "/projects/AP/retrospectives/since-last";
const MINUTE = 60_000;

// AP-1 finished by session 1, then AP-2, a defect it caused, by session 2.
async function portalWithDefectFinished(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/edit", { kind: "defect" });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/finish", {
		session: 2,
		cause: "AP-1",
	});
	return portal;
}

// The session 1 of AP, opened by the Claude Code session of the fixture
// batches, claims AP-1 at minute 1, reports a model request from minute 2 to
// 4, and finishes AP-1 at minute 10.
async function portalWithUsage(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(10);
	await portal.postLogs(
		batchOf({
			...apiRequest(noon.add({ minutes: 4 })),
			duration_ms: { intValue: 2 * MINUTE },
		}),
	);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	return portal;
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

test("the address answers the defects with a cause and the work items finished", async () => {
	const portal = await portalWithDefectFinished();

	const answer = await portal.get(ADDRESS);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		defects: [
			{
				item: "AP-2",
				title: "The second task",
				cause: "AP-1",
				causeTitle: "The first task",
			},
		],
		workItems: [
			{
				item: "AP-1",
				title: "The first task",
				kind: "task",
				faultsCaught: 0,
				findingsRejected: 0,
			},
			{
				item: "AP-2",
				title: "The second task",
				kind: "defect",
				faultsCaught: 0,
				findingsRejected: 0,
			},
		],
	});
});

test("the address names the retrospective the period starts at", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const { body } = await portal.get(ADDRESS);

	assert.deepEqual(body, { retrospective: 1, defects: [], workItems: [] });
});

test("a work item with usage has its money and its working time", async () => {
	const portal = await portalWithUsage();

	const { body } = await portal.get(ADDRESS);

	assert.deepEqual(
		[body.workItems[0].costUsd, body.workItems[0].workingMs],
		[0.25, 2 * MINUTE],
	);
});

test("with nothing finished, each list is empty", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(ADDRESS);

	assert.deepEqual(body, { defects: [], workItems: [] });
});

test("a read that names its session is that session's sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await portal.get(`${ADDRESS}?session=1`);

	assert.equal(answer.status, 200);
	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"session-seen",
	]);
});

test("a session that is not a whole number is refused with 400, and nothing is added", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await portal.get(`${ADDRESS}?session=abc`);

	assert.equal(answer.status, 400);
	assert.equal(await countOf(portal), before);
});

test("a project that does not exist is refused with 404", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/QQ/retrospectives/since-last");

	assert.equal(answer.status, 404);
});

test("a project that does not exist is refused with 404 with a session named", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(
		"/projects/QQ/retrospectives/since-last?session=1",
	);

	assert.equal(answer.status, 404);
});

test("the reading of the retrospectives holds neither list", async () => {
	const portal = await portalWithDefectFinished();

	const { body } = await portal.get("/projects/AP/retrospectives");

	assert.deepEqual(body, {
		retrospectives: [],
		kinds: [],
		suggestions: [],
		unsorted: { findings: [], rest: 0 },
		due: { causes: 1 },
	});
});
