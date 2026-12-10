import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";

// The rules are in docs/design/retrospective.md, "The work after each
// retrospective: the address and the table (AP-251)".

const ADDRESS = "/projects/AP/retrospectives/periods";
const NO_SUGGESTIONS = { made: 0, inEffect: 0, helped: 0, withdrawn: 0 };

// AP-1 finished by session 2, then retrospective 1, AP-3, started by session
// 1 and finished.
async function portalWithOneRetrospective(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 2 });
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	return portal;
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

test("the address answers the work before retrospective 1 and after it", async () => {
	const portal = await portalWithOneRetrospective();

	const answer = await portal.get(ADDRESS);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		periods: [
			{
				workItems: 1,
				withUsage: 0,
				costUsd: 0,
				workingMs: 0,
				faultsCaught: 0,
				faultsByHuman: 0,
				defectsCaused: 0,
			},
			{
				workItems: 0,
				withUsage: 0,
				costUsd: 0,
				workingMs: 0,
				faultsCaught: 0,
				faultsByHuman: 0,
				defectsCaused: 0,
				retrospective: { number: 1, item: "AP-3", suggestions: NO_SUGGESTIONS },
			},
		],
	});
});

test("with no retrospective the periods are an empty list", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(ADDRESS);

	assert.deepEqual(body, { periods: [] });
});

test("periods is not taken for the number of a retrospective", async () => {
	const portal = await portalWithOneRetrospective();

	const periods = await portal.get(ADDRESS);
	const one = await portal.get("/projects/AP/retrospectives/1");

	assert.equal(periods.status, 200);
	assert.equal("periods" in periods.body, true);
	assert.equal(one.status, 200);
	assert.equal("periods" in one.body, false);
});

test("a read that names its session is that session's sign of life", async () => {
	const portal = await portalWithOneRetrospective();
	const before = await countOf(portal);

	const answer = await portal.get(`${ADDRESS}?session=2`);

	assert.equal(answer.status, 200);
	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"session-seen",
	]);
});

test("a session that is not a whole number is refused with 400, and nothing is added", async () => {
	const portal = await portalWithOneRetrospective();
	const before = await countOf(portal);

	const answer = await portal.get(`${ADDRESS}?session=abc`);

	assert.equal(answer.status, 400);
	assert.equal(await countOf(portal), before);
});

test("a project that does not exist is refused with 404", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/QQ/retrospectives/periods");

	assert.equal(answer.status, 404);
});

test("a project that does not exist is refused with 404 with a session named", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(
		"/projects/QQ/retrospectives/periods?session=1",
	);

	assert.equal(answer.status, 404);
});

test("another project has its own periods", async () => {
	const portal = await portalWithOneRetrospective();

	const { body } = await portal.get("/projects/XY/retrospectives/periods");

	assert.deepEqual(body, { periods: [] });
});
