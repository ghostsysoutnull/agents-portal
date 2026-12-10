import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;

function startHandoff(portal: Portal, session: number) {
	return portal.post(`/projects/AP/sessions/${session}/handing-off`, {});
}

async function handoffStartedAtOnTimeline(portal: Portal, session: number) {
	const { body } = await portal.get("/projects/AP/timeline");
	const lane = body.sessions.find(
		(lane: { session: { number: number } }) => lane.session.number === session,
	);
	return lane.handoffStartedAt;
}

test("starting a handoff answers its time as text", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(1);

	const answer = await startHandoff(portal, 1);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, { handoffStartedAt: "2026-12-04T12:01:00Z" });
});

test("the start records the sign of life, then the start", async () => {
	const portal = await portalWithTwoSessions();

	await startHandoff(portal, 1);

	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"session-seen",
		"handoff-started",
	]);
});

test("the lane of a session whose handoff started has its time on the timeline", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(1);
	await startHandoff(portal, 1);

	assert.equal(
		await handoffStartedAtOnTimeline(portal, 1),
		"2026-12-04T12:01:00Z",
	);
});

test("the lane of a session whose handoff did not start has no such key", async () => {
	const portal = await portalWithTwoSessions();
	await startHandoff(portal, 1);

	const { body } = await portal.get("/projects/AP/timeline");

	assert.equal("handoffStartedAt" in body.sessions[1], false);
});

test("a second start answers the time of the first and records no second start", async () => {
	const portal = await portalWithTwoSessions();
	await startHandoff(portal, 1);
	portal.atMinute(1);

	const answer = await startHandoff(portal, 1);

	assert.equal(answer.body.handoffStartedAt, "2026-12-04T12:00:00Z");
	const kinds = await eventKinds(portal, "AP");
	assert.equal(kinds.filter((kind) => kind === "handoff-started").length, 1);
});

test("a claim through the API, which is a sign of life of the same moment, ends the handoff", async () => {
	const portal = await portalWithTwoSessions();
	await startHandoff(portal, 1);

	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	assert.equal(await handoffStartedAtOnTimeline(portal, 1), undefined);
});

test("a dead session that starts its handoff is told it came back", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await startHandoff(portal, 1);

	assert.deepEqual(answer.body, {
		handoffStartedAt: "2026-12-04T12:30:00Z",
		cameBack: { item: "AP-1", regained: true },
	});
	assert.equal(
		await handoffStartedAtOnTimeline(portal, 1),
		"2026-12-04T12:30:00Z",
	);
});

test("an ended session is refused, and nothing is recorded", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventKinds(portal, "AP");

	const answer = await startHandoff(portal, 1);

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("an unknown session is refused, and nothing is recorded", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await startHandoff(portal, 3);

	assert.equal(answer.status, 404);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a body that is not JSON is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.request(
		"http://127.0.0.1:4270/api/projects/AP/sessions/1/handing-off",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: "not JSON",
		},
	);

	assert.equal(answer.status, 400);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});
