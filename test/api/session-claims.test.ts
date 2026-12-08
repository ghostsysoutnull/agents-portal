import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;
const NOON = "2026-12-04T12:00:00Z";

type ClaimAnswered = {
	readonly item: string;
	readonly title: string;
	readonly beganAt: string;
	readonly endedAt?: string;
};

async function claimsOf(portal: Portal, session: number) {
	const answer = await portal.get(`/projects/AP/sessions/${session}`);
	return answer.body.claims as ClaimAnswered[];
}

async function claim(portal: Portal, item: string, session = 1) {
	await portal.post(`/projects/AP/items/${item}/claim`, { session });
}

async function finish(portal: Portal, item: string, session = 1) {
	await portal.post(`/projects/AP/items/${item}/finish`, { session });
}

test("a session that claimed nothing has no claims", async () => {
	const portal = await portalWithTwoSessions();

	assert.deepEqual(await claimsOf(portal, 1), []);
});

test("a claim still held has the work item's id and title, when it began, and no end", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");

	const [held, ...others] = await claimsOf(portal, 1);

	assert.deepEqual(held, {
		item: "AP-1",
		title: "The first task",
		beganAt: NOON,
	});
	assert.equal("endedAt" in (held ?? {}), false);
	assert.equal(others.length, 0);
});

test("the claims of a session come oldest first, each ended when its work item was finished", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-2");
	portal.atMinute(5);
	await finish(portal, "AP-2");
	await claim(portal, "AP-1");

	const claims = await claimsOf(portal, 1);

	assert.deepEqual(
		claims.map(({ item, beganAt, endedAt }) => [item, beganAt, endedAt]),
		[
			["AP-2", NOON, "2026-12-04T12:05:00Z"],
			["AP-1", "2026-12-04T12:05:00Z", undefined],
		],
	);
});

test("a claim by another session is not among the claims of this one", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await claim(portal, "AP-2", 2);

	const claims = await claimsOf(portal, 2);

	assert.deepEqual(
		claims.map(({ item }) => item),
		["AP-2"],
	);
});

test("a claim ended by a handoff ends at the handoff", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");
	portal.atMinute(10);
	await portal.post("/projects/AP/sessions/1/handoff", {
		done: "d",
		left: "l",
		learned: "n",
		itemsDone: [],
		itemsLeft: [],
	});

	const [ended] = await claimsOf(portal, 1);

	assert.equal(ended?.endedAt, "2026-12-04T12:10:00Z");
});

test("a claim that lapsed with a dead session ends at its last sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.equal(answer.body.session.state, "dead");
	assert.deepEqual(
		answer.body.claims.map(({ item, endedAt }: ClaimAnswered) => [
			item,
			endedAt,
		]),
		[["AP-1", NOON]],
	);
	assert.equal("item" in answer.body, false);
});

test("a dead session that came back and regained its claim has a row for each claim of the work item", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await portal.get("/projects/AP/briefing?session=1");

	const claims = await claimsOf(portal, 1);

	assert.deepEqual(
		claims.map(({ item, beganAt, endedAt }) => [item, beganAt, endedAt]),
		[
			["AP-1", NOON, NOON],
			["AP-1", "2026-12-04T12:30:00Z", undefined],
		],
	);
});

test("the title of a claim is the title the work item has now", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/edit", {
		title: "A clearer title",
	});

	const [held] = await claimsOf(portal, 1);

	assert.equal(held?.title, "A clearer title");
});

test("a claim on a work item since archived still has its title", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1");
	portal.atMinute(1);
	await finish(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/archive", {});

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(
		answer.body.claims.map(({ item, title, endedAt }: ClaimAnswered) => [
			item,
			title,
			endedAt,
		]),
		[["AP-1", "The first task", "2026-12-04T12:01:00Z"]],
	);
});

test("the answer says when it was made", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.equal(answer.body.asOf, "2026-12-04T12:03:00Z");
});
