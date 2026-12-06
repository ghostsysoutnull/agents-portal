import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, portalWithTwoSessions } from "./portal.ts";

const FINDING = "/projects/AP/items/AP-1/finding";

// A remark of the reviewer's on AP-1, about AP-2.
function remark(more: object = {}) {
	return {
		foundBy: "reviewer",
		forLater: "AP-2",
		text: "The Slice page will need the epic's title.",
		...more,
	};
}

test("a finding for later answers the finding with forLater, and the work item with the finding", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(FINDING, remark());

	assert.equal(answer.status, 200);
	assert.deepEqual(
		[
			answer.body.finding.forLater,
			"countsAgainst" in answer.body.finding,
			"rejected" in answer.body.finding,
			answer.body.item.id,
			answer.body.findings,
		],
		["AP-2", false, false, "AP-1", [answer.body.finding]],
	);
});

test("the work item a finding for later concerns has its note on its own address", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(FINDING, remark());

	const { body } = await portal.get("/projects/AP/items/AP-2");

	assert.deepEqual(
		body.notes.map(({ text }: { text: string }) => text),
		[
			"A remark for later, found by reviewer on AP-1, The first task: The Slice page will need the epic's title.",
		],
	);
});

test("a forLater that is a number is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post(
		FINDING,
		remark({ forLater: 2, session: 1 }),
	);

	assert.equal(answer.status, 400);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a forLater that names no work item is refused by the record, after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post(
		FINDING,
		remark({ forLater: "AP-99", session: 1 }),
	);

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"forLater".*no work item AP-99/);
	assert.deepEqual(await eventKinds(portal, "AP"), [...before, "session-seen"]);
});
