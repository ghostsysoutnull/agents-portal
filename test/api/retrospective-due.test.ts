import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	finishNewTask,
	finishNewTasks,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const RETROSPECTIVES = "/projects/AP/retrospectives";

// The sessions 1 and 2 and the work items AP-1 and AP-2, with retrospective 1
// started by session 1 as AP-3.
async function portalWithRetrospectiveStarted(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	return portal;
}

test("the 9th work item finished answers no retrospective due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 8);

	const ninth = await finishNewTask(portal);

	assert.equal(ninth.status, 200);
	assert.equal(ninth.body.retrospectiveDue, undefined);
});

test("the 10th work item finished answers the retrospective due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 9);

	const tenth = await finishNewTask(portal);

	assert.equal(tenth.body.item.status, "done");
	assert.deepEqual(tenth.body.retrospectiveDue, { finished: 10 });
});

test("the finish that closes a retrospective while 10 others were finished during it answers the due", async () => {
	const portal = await portalWithRetrospectiveStarted();
	await finishNewTasks(portal, 10, 2);

	const close = await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
	});

	assert.deepEqual(close.body.retrospectiveDue, { finished: 10, since: 1 });
});

test("a refused finish answers no due, and adds nothing but its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 10);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	const before = (await eventKinds(portal, "AP")).length;

	const answer = await portal.post("/projects/AP/items/AP-1/finish", {
		session: 2,
	});

	assert.equal(answer.status, 409);
	assert.equal(answer.body.retrospectiveDue, undefined);
	assert.deepEqual((await eventKinds(portal, "AP")).slice(before), [
		"session-seen",
	]);
});

test("the reading answers the due beside the retrospectives", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 10);

	const { body } = await portal.get(RETROSPECTIVES);

	assert.deepEqual(body, {
		retrospectives: [],
		kinds: [],
		suggestions: [],
		unsorted: { findings: [], rest: 0 },
		due: { finished: 10 },
	});
});

test("the reading answers no due when none is due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 9);

	const { body } = await portal.get(RETROSPECTIVES);

	assert.deepEqual(body, {
		retrospectives: [],
		kinds: [],
		suggestions: [],
		unsorted: { findings: [], rest: 0 },
	});
});

test("the answer of a start has no due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 10);

	const { body } = await portal.post(RETROSPECTIVES, { session: 1 });

	assert.equal(body.begun, "new");
	assert.equal(body.due, undefined);
});

test("the briefing of the lead and of its address has the due", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 10);

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const read = await portal.get("/projects/AP/briefing");

	const retrospective = { due: { finished: 10 } };
	assert.deepEqual(lead.body.briefing.retrospective, retrospective);
	assert.deepEqual(read.body.briefing.retrospective, retrospective);
});

test("the briefing of the lead and of its address names the one under way and its holder", async () => {
	const portal = await portalWithRetrospectiveStarted();

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const read = await portal.get("/projects/AP/briefing");

	const retrospective = { underWay: { number: 1, heldBy: 1 } };
	assert.deepEqual(lead.body.briefing.retrospective, retrospective);
	assert.deepEqual(read.body.briefing.retrospective, retrospective);
});

test("the briefing of the lead and of its address names the one under way that no session holds", async () => {
	const portal = await portalWithRetrospectiveStarted();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const read = await portal.get("/projects/AP/briefing");

	const retrospective = { underWay: { number: 1 } };
	assert.deepEqual(lead.body.briefing.retrospective, retrospective);
	assert.deepEqual(read.body.briefing.retrospective, retrospective);
});

test("the briefing of the lead and of its address has no retrospective when none is due or under way", async () => {
	const portal = await portalWithTwoSessions();
	await finishNewTasks(portal, 9);

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const read = await portal.get("/projects/AP/briefing");

	assert.equal("retrospective" in lead.body.briefing, false);
	assert.equal("retrospective" in read.body.briefing, false);
});
