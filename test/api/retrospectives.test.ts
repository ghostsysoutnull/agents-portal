import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const SILENCE_LIMIT_MINUTES = 30;
const ADDRESS = "/projects/AP/retrospectives";

// The work items AP-1 and AP-2 exist already, so the first retrospective's is
// AP-3.
const FIRST = {
	number: 1,
	item: "AP-3",
	session: 1,
	startedAt: "2026-12-04T12:00:00Z",
	status: "started",
};

async function startBy(portal: Portal, session: number) {
	return portal.post(ADDRESS, { session });
}

async function kindsAfter(portal: Portal, count: number): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(count);
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

test("a first start is answered with the new retrospective, held by the session, and the reading", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await startBy(portal, 1);

	assert.equal(answer.status, 200);
	const started = { ...FIRST, heldBy: 1 };
	assert.deepEqual(answer.body, {
		retrospective: started,
		begun: "new",
		retrospectives: [started],
		kinds: [],
		suggestions: [],
		unsorted: { findings: [], rest: 0 },
	});
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"item-created",
		"item-claimed",
		"retrospective-started",
	]);
});

test("a start by the session that holds it adds only its sign of life, and is already held", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	const before = await countOf(portal);

	const answer = await startBy(portal, 1);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.begun, "already-held");
	assert.deepEqual(answer.body.retrospective, { ...FIRST, heldBy: 1 });
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a start of one no session holds takes it over with one claim", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	const before = await countOf(portal);

	const answer = await startBy(portal, 2);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.begun, "taken-over");
	assert.deepEqual(answer.body.retrospective, { ...FIRST, heldBy: 2 });
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"item-claimed",
	]);
});

test("a start of one another session holds is refused after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	const before = await countOf(portal);

	const answer = await startBy(portal, 2);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Work item AP-3 is held by session 1: claim another work item, or ask that session to finish or hand off.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a start without a session is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await portal.post(ADDRESS, {});

	assert.equal(answer.status, 400);
	assert.equal(await countOf(portal), before);
});

test("a start with a session that is not a whole number from 1 is refused before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await startBy(portal, 0);

	assert.equal(answer.status, 400);
	assert.equal(await countOf(portal), before);
});

test("a field beside the session is not refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(ADDRESS, { session: 1, kind: "defect" });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.begun, "new");
});

test("a start in a project that does not exist is refused with 404", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/QQ/retrospectives", {
		session: 1,
	});

	assert.equal(answer.status, 404);
});

test("a start by a session the project does not have is refused with 404, and adds nothing", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await startBy(portal, 3);

	assert.equal(answer.status, 404);
	assert.equal(await countOf(portal), before);
});

test("a start by a session that has ended is refused with 409, and adds nothing", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await countOf(portal);

	const answer = await startBy(portal, 1);

	assert.equal(answer.status, 409);
	assert.equal(await countOf(portal), before);
});

test("a dead session that held it comes back with its start, and holds it already", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await startBy(portal, 1);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.begun, "already-held");
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: true });
});

test("a dead session whose retrospective another session took over since is refused, and told it did not get it back", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await startBy(portal, 2);

	const answer = await startBy(portal, 1);

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /is held by session 2/);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: false });
});

test("the reading of a project with no retrospective has empty lists", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(ADDRESS);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		retrospectives: [],
		kinds: [],
		suggestions: [],
		unsorted: { findings: [], rest: 0 },
	});
});

test("the reading lists the retrospectives by number, with the status and the holder of each", async () => {
	const portal = await portalWithTwoSessions();
	await startBy(portal, 1);
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	portal.atMinute(1);
	await startBy(portal, 2);

	const answer = await portal.get(ADDRESS);

	assert.deepEqual(answer.body.retrospectives, [
		{ ...FIRST, status: "done" },
		{
			number: 2,
			item: "AP-4",
			session: 2,
			startedAt: "2026-12-04T12:01:00Z",
			status: "started",
			heldBy: 2,
		},
	]);
});

test("a reading that names its session is that session's sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	await portal.get(`${ADDRESS}?session=1`);

	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a reading of a project that does not exist is refused with 404", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/QQ/retrospectives");

	assert.equal(answer.status, 404);
});

test("a reading whose session does not fit is refused with 400, before the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await portal.get(`${ADDRESS}?session=0`);

	assert.equal(answer.status, 400);
	assert.equal(await countOf(portal), before);
});

test("a reading that names a session the project does not have is refused with 404", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(`${ADDRESS}?session=3`);

	assert.equal(answer.status, 404);
});

test("a reading that names a session that has ended is refused with 409", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.get(`${ADDRESS}?session=1`);

	assert.equal(answer.status, 409);
});
