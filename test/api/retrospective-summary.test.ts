import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

// A done retrospective's summary in the reading and in the start's answer. The
// rules are in docs/design/retrospective.md, "The Quality page and the feed,
// second part (AP-142)". The first retrospective's work item is AP-3.

const ADDRESS = "/projects/AP/retrospectives";
const NOTE = "Three kinds made and 12 findings sorted.\n\nDone:\n- Kind 1.";

const FIRST_DONE = {
	number: 1,
	item: "AP-3",
	session: 1,
	startedAt: "2026-12-04T12:00:00Z",
	status: "done",
};

// Session 1 starts retrospective 1 and finishes it with the closing note.
async function portalWithFirstDone(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(ADDRESS, { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		closingNote: NOTE,
	});
	return portal;
}

test("the reading has a done retrospective's whole closing note as its summary", async () => {
	const portal = await portalWithFirstDone();

	const answer = await portal.get(ADDRESS);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.retrospectives, [
		{ ...FIRST_DONE, summary: NOTE },
	]);
});

test("the start's answer has the summary of the one done before, and none for the new one", async () => {
	const portal = await portalWithFirstDone();

	const answer = await portal.post(ADDRESS, { session: 2 });

	assert.equal(answer.status, 200);
	const started = {
		number: 2,
		item: "AP-4",
		session: 2,
		startedAt: "2026-12-04T12:00:00Z",
		status: "started",
		heldBy: 2,
	};
	assert.deepEqual(answer.body.retrospective, started);
	assert.deepEqual(answer.body.retrospectives, [
		{ ...FIRST_DONE, summary: NOTE },
		started,
	]);
});

test("a retrospective finished with no closing note has no summary in the reading", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(ADDRESS, { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const answer = await portal.get(ADDRESS);

	assert.deepEqual(answer.body.retrospectives, [FIRST_DONE]);
});
