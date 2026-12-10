import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	fixtureBatch,
	subAgentRequest,
} from "../telemetry/batches.ts";
import {
	eventKinds,
	handoffSections,
	Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const TIMELINE = "/projects/AP/timeline";

// The portal of the two live sessions of AP, the first holding AP-1 since
// noon.
async function portalWithHeldItem(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

test("the timeline is as of the clock's time, with its minutes as a number and its step of 5 seconds", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(10);

	const { status, body } = await portal.get(`${TIMELINE}?minutes=5`);

	assert.deepEqual(
		[status, body.asOf, body.minutes, body.from, body.stepSeconds],
		[200, "2026-12-04T12:10:00Z", 5, "2026-12-04T12:05:00Z", 5],
	);
});

test("a timeline asked for with no minutes is of the last 2", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(10);

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual([body.minutes, body.from], [2, "2026-12-04T12:08:00Z"]);
});

for (const minutes of [2, 5, 10, 30]) {
	test(`a timeline of ${minutes} minutes is allowed`, async () => {
		const portal = await portalWithTwoSessions();

		const { status, body } = await portal.get(`${TIMELINE}?minutes=${minutes}`);

		assert.deepEqual([status, body.minutes], [200, minutes]);
	});
}

for (const minutes of ["1", "05", "5.0", "", "abc", "60"]) {
	test(`a timeline of "${minutes}" minutes is refused as invalid`, async () => {
		const portal = await portalWithTwoSessions();

		const { status } = await portal.get(`${TIMELINE}?minutes=${minutes}`);

		assert.equal(status, 400);
	});
}

test("the minutes are refused before the project is looked for", async () => {
	const portal = new Portal();

	const { status } = await portal.get("/projects/NOPE/timeline?minutes=1");

	assert.equal(status, 400);
});

test("the timeline of a project that does not exist is refused as not found", async () => {
	const portal = new Portal();

	const { status } = await portal.get("/projects/NOPE/timeline");

	assert.equal(status, 404);
});

test("the timeline of a project with no session has no lane", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(body.sessions, []);
});

test("each live session has a lane with the session as activity answers it", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(TIMELINE);
	const { body: activity } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.sessions.map(({ session }: { session: object }) => session),
		activity.sessions.map(({ session }: { session: object }) => session),
	);
});

test("a session that holds a work item has it by its id, kind and title alone, and since when", async () => {
	const portal = await portalWithHeldItem();
	portal.atMinute(1);

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(
		[body.sessions[0].item, body.sessions[0].heldSince],
		[
			{ id: "AP-1", kind: "task", title: "The first task" },
			"2026-12-04T12:00:00Z",
		],
	);
});

test("a session that holds nothing has no item and no held since", async () => {
	const portal = await portalWithHeldItem();

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(Object.keys(body.sessions[1]).sort(), [
		"happened",
		"humanSpokeAt",
		"questions",
		"runs",
		"session",
	]);
});

test("a lane has its runs and what happened, with times as text", async () => {
	const portal = await portalWithHeldItem();
	portal.atMinute(1);

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(body.sessions[0].runs, [
		{ startedAt: "2026-12-04T12:00:00Z", models: [], steps: [] },
	]);
	assert.deepEqual(
		body.sessions[0].happened.map(({ at, what }: Record<string, string>) => [
			at,
			what,
		]),
		[
			["2026-12-04T12:00:00Z", "session-took-lead"],
			["2026-12-04T12:00:00Z", "item-claimed"],
		],
	);
});

test("what happened in a lane titles the slice and the epic its entries name, as they are now", async () => {
	const portal = await portalWithHeldItem();
	await portal.post("/projects/AP/slices", {
		title: "You see it",
		description: "",
	});
	await portal.post("/projects/AP/slices/1/edit", { title: "You see more" });
	await portal.post("/projects/AP/epics", {
		title: "Quality",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1, session: 1 });
	await portal.post("/projects/AP/items/AP-1/place", { epic: 1, session: 1 });

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(
		body.sessions[0].happened
			.filter(({ what }: { what: string }) => what.startsWith("item-placed"))
			.map(({ sliceTitle, epicTitle }: Record<string, string>) => [
				sliceTitle,
				epicTitle,
			]),
		[
			["You see more", undefined],
			[undefined, "Quality"],
		],
	);
});

test("a session that handed off has no lane", async () => {
	const portal = await portalWithHeldItem();
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(
		body.sessions.map(
			({ session }: { session: { number: number } }) => session.number,
		),
		[1],
	);
});

test("reading the timeline adds no event", async () => {
	const portal = await portalWithHeldItem();
	const before = await eventKinds(portal, "AP");

	await portal.get(`${TIMELINE}?minutes=30`);

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a read with a session in the address is that session's sign of life, and an unknown session is refused first", async () => {
	const portal = await portalWithTwoSessions();

	const known = await portal.get(`${TIMELINE}?session=1`);
	const unknown = await portal.get(`${TIMELINE}?session=9&minutes=1`);

	assert.deepEqual([known.status, unknown.status], [200, 404]);
});

test("the answer of activity has no new key of the timeline's", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(Object.keys(body).sort(), [
		"asOf",
		"deadSessions",
		"feed",
		"questions",
		"sessions",
		"telegram",
		"work",
	]);
});

// A portal whose session 1 is led by the fixture's Claude Code session, with
// the clock at 16:12 of the day the fixture batches were made.
async function portalWithReports(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atTimeAfterNoon({ hours: 28, minutes: 12 });
	return portal;
}

test("a step is answered with its keys, and its times as text", async () => {
	const portal = await portalWithReports();
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:11:07Z"))),
	);

	const { body } = await portal.get(TIMELINE);

	const [step] = body.sessions[0].runs[0].steps;
	assert.deepEqual(Object.keys(step).sort(), [
		"at",
		"outputTokens",
		"recordedAt",
		"requests",
		"tools",
	]);
	assert.deepEqual(
		[step.at, step.recordedAt, step.requests],
		["2026-12-05T16:11:05Z", "2026-12-05T16:12:00Z", 1],
	);
});

test("a sub-agent's run is answered with its id and its type", async () => {
	const portal = await portalWithReports();
	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));

	const { body } = await portal.get(TIMELINE);

	const [, subAgent] = body.sessions[0].runs;
	assert.deepEqual(
		[subAgent.subAgentId, subAgent.subAgentType],
		["abfbfc96b834fdacd", "Explore"],
	);
});

test("a sub-agent's run whose type is not known has no type", async () => {
	const portal = await portalWithReports();
	const madeAt = Temporal.Instant.from("2026-12-05T16:11:07Z");
	await portal.postLogs(batchOf(subAgentRequest(madeAt, "unknown-1")));

	const { body } = await portal.get(TIMELINE);

	const [, subAgent] = body.sessions[0].runs;
	assert.deepEqual(
		[subAgent.subAgentId, "subAgentType" in subAgent],
		["unknown-1", false],
	);
});
