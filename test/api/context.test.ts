import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	SECOND_SESSION_ID,
	subAgentRequest,
} from "../telemetry/batches.ts";
import { type Answer, handoffSections, noon, Portal } from "./portal.ts";

const ORIGIN = "http://127.0.0.1:4270";

// The fixture's model request has 10 input, 30 cache read and 40 cache
// creation tokens.
const TOKENS_OF_A_REQUEST = 80;

type Entry = { readonly session: { readonly number: number } };

// A portal with the project AP and its session 1, opened at noon by the Claude
// Code session of the fixture batches, with the lines of its setup forgotten.
async function portalWithLead(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.forgetLoggedLines();
	return portal;
}

function postShare(
	portal: Portal,
	usedPercentage: unknown,
	claudeCodeSessionId: unknown = FIXTURE_SESSION_ID,
): Promise<Answer> {
	return portal.post("/context", { claudeCodeSessionId, usedPercentage });
}

async function postModelRequest(portal: Portal, minute: number) {
	await portal.postLogs(batchOf(apiRequest(noon.add({ minutes: minute }))));
}

async function contextEventsOf(portal: Portal) {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.filter(
		(event: { kind: string }) => event.kind === "context-reported",
	);
}

async function activityEntryOf(portal: Portal, session: number) {
	const { body } = await portal.get("/projects/AP/activity");
	return body.sessions.find((entry: Entry) => entry.session.number === session);
}

async function laneOf(portal: Portal, session: number) {
	const { body } = await portal.get("/projects/AP/timeline");
	return body.sessions.find((lane: Entry) => lane.session.number === session);
}

test("a share of a live session is answered with an empty object", async () => {
	const portal = await portalWithLead();

	const answer = await postShare(portal, 91);

	assert.deepEqual(answer, { status: 200, body: {} });
});

test("a share of a live session is recorded with the share", async () => {
	const portal = await portalWithLead();

	await postShare(portal, 91);

	const events = await contextEventsOf(portal);
	assert.deepEqual(
		events.map(({ actor, details }: { actor: object; details: object }) => ({
			actor,
			details,
		})),
		[{ actor: { kind: "session", session: 1 }, details: { share: 91 } }],
	);
});

test("a share is rounded to a whole number, a half up", async () => {
	const portal = await portalWithLead();

	await postShare(portal, 90.5);

	const [event] = await contextEventsOf(portal);
	assert.deepEqual(event.details, { share: 91 });
});

test("a share of a Claude Code session with no session here is answered as one recorded, and records nothing", async () => {
	const portal = await portalWithLead();

	const answer = await postShare(portal, 91, SECOND_SESSION_ID);

	assert.deepEqual(
		[answer, await contextEventsOf(portal)],
		[{ status: 200, body: {} }, []],
	);
});

test("a Claude Code session id of white space alone is taken, and records nothing", async () => {
	const portal = await portalWithLead();

	const answer = await postShare(portal, 91, "   ");

	assert.deepEqual(
		[answer, await contextEventsOf(portal)],
		[{ status: 200, body: {} }, []],
	);
});

test("a share of a session that handed off is answered as one recorded, and records nothing", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await postShare(portal, 91);

	assert.deepEqual(
		[answer, await contextEventsOf(portal)],
		[{ status: 200, body: {} }, []],
	);
});

test("a share of a session found dead records nothing and does not bring it back", async () => {
	const portal = await portalWithLead();
	portal.atMinute(45);

	await postShare(portal, 91);

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.deepEqual(
		[body.session.state, await contextEventsOf(portal)],
		["dead", []],
	);
});

test("a share is no sign of life of its session", async () => {
	const portal = await portalWithLead();
	portal.atMinute(20);
	await postShare(portal, 91);

	portal.atMinute(30);

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "dead");
});

test("a share that is recorded logs the line of a write", async () => {
	const portal = await portalWithLead();

	await postShare(portal, 91);

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 POST /api/context 200, 0 ms",
	]);
});

test("a share that repeats the last one logs no line", async () => {
	const portal = await portalWithLead();
	await postShare(portal, 91);
	portal.forgetLoggedLines();

	await postShare(portal, 91);

	assert.deepEqual(portal.loggedLines(), []);
});

test("a share of a Claude Code session with no session here logs no line", async () => {
	const portal = await portalWithLead();

	await postShare(portal, 91, SECOND_SESSION_ID);

	assert.deepEqual(portal.loggedLines(), []);
});

const BODIES_THAT_DO_NOT_FIT: ReadonlyArray<readonly [string, object]> = [
	[
		"a negative share",
		{ claudeCodeSessionId: FIXTURE_SESSION_ID, usedPercentage: -1 },
	],
	[
		"a share as text",
		{ claudeCodeSessionId: FIXTURE_SESSION_ID, usedPercentage: "91" },
	],
	[
		"a share of null",
		{ claudeCodeSessionId: FIXTURE_SESSION_ID, usedPercentage: null },
	],
	["no share", { claudeCodeSessionId: FIXTURE_SESSION_ID }],
	["an empty id", { claudeCodeSessionId: "", usedPercentage: 91 }],
	["an id that is a number", { claudeCodeSessionId: 7, usedPercentage: 91 }],
	["an id of null", { claudeCodeSessionId: null, usedPercentage: 91 }],
	["no id", { usedPercentage: 91 }],
];

for (const [what, body] of BODIES_THAT_DO_NOT_FIT) {
	test(`a body with ${what} is refused with 400, and records nothing`, async () => {
		const portal = await portalWithLead();

		const answer = await portal.post("/context", body);

		assert.deepEqual([answer.status, await contextEventsOf(portal)], [400, []]);
	});
}

// JSON.parse reads a number too large for a double as Infinity.
test("a share too large to be a number is refused with 400", async () => {
	const portal = await portalWithLead();

	const answer = await portal.request(`${ORIGIN}/api/context`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: `{"claudeCodeSessionId": "${FIXTURE_SESSION_ID}", "usedPercentage": 1e999}`,
	});

	assert.equal(answer.status, 400);
});

test("a refused body logs the line of a refusal", async () => {
	const portal = await portalWithLead();

	const answer = await postShare(portal, -1);

	assert.deepEqual(portal.loggedLines(), [
		`12:00:00 POST /api/context 400 ${answer.body.refusal}`,
	]);
});

test("a share that is not JSON is refused with 415", async () => {
	const portal = await portalWithLead();

	const answer = await portal.request(`${ORIGIN}/api/context`, {
		method: "POST",
		headers: { "content-type": "text/plain" },
		body: JSON.stringify({
			claudeCodeSessionId: FIXTURE_SESSION_ID,
			usedPercentage: 91,
		}),
	});

	assert.deepEqual([answer.status, await contextEventsOf(portal)], [415, []]);
});

test("a share sent to a host that is not the portal's own is refused with 403", async () => {
	const portal = await portalWithLead();

	const answer = await portal.request("http://evil.example:4270/api/context", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			claudeCodeSessionId: FIXTURE_SESSION_ID,
			usedPercentage: 91,
		}),
	});

	assert.deepEqual([answer.status, await contextEventsOf(portal)], [403, []]);
});

test("a live session on activity with no request and no share has no context", async () => {
	const portal = await portalWithLead();

	const entry = await activityEntryOf(portal, 1);

	assert.equal("context" in entry, false);
});

test("a live session on activity has the tokens of its main agent's request", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await postModelRequest(portal, 1);

	const entry = await activityEntryOf(portal, 1);

	assert.deepEqual(entry.context, { tokens: TOKENS_OF_A_REQUEST });
});

test("a sub-agent's request gives a live session on activity no context", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await portal.postLogs(
		batchOf(subAgentRequest(noon.add({ minutes: 1 }), "a1", "developer")),
	);

	const entry = await activityEntryOf(portal, 1);

	assert.equal("context" in entry, false);
});

test("a live session on activity has the share alone when it has no request", async () => {
	const portal = await portalWithLead();
	await postShare(portal, 91);

	const entry = await activityEntryOf(portal, 1);

	assert.deepEqual(entry.context, { share: 91 });
});

test("a live session on activity has its tokens and its share", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await postModelRequest(portal, 1);
	await postShare(portal, 91);

	const entry = await activityEntryOf(portal, 1);

	assert.deepEqual(entry.context, { tokens: TOKENS_OF_A_REQUEST, share: 91 });
});

test("a live session on activity has its context beside humanSpokeAt", async () => {
	const portal = await portalWithLead();
	await postShare(portal, 91);

	const entry = await activityEntryOf(portal, 1);

	assert.deepEqual(Object.keys(entry), [
		"session",
		"humanSpokeAt",
		"context",
		"runs",
	]);
});

test("each live session on activity has its own context", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await postShare(portal, 91);

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.sessions.map((entry: { context?: object }) => entry.context),
		[{ share: 91 }, undefined],
	);
});

test("a lane of the timeline with no request and no share has no context", async () => {
	const portal = await portalWithLead();

	const lane = await laneOf(portal, 1);

	assert.equal("context" in lane, false);
});

test("a lane of the timeline has the tokens and the share of its session", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await postModelRequest(portal, 1);
	await postShare(portal, 91);

	const lane = await laneOf(portal, 1);

	assert.deepEqual(lane.context, { tokens: TOKENS_OF_A_REQUEST, share: 91 });
});

test("a lane of the timeline has the share alone when its session has no request", async () => {
	const portal = await portalWithLead();
	await postShare(portal, 91);

	const lane = await laneOf(portal, 1);

	assert.deepEqual(lane.context, { share: 91 });
});

test("the session of an activity entry with a context gains nothing", async () => {
	const portal = await portalWithLead();
	await postShare(portal, 91);

	const entry = await activityEntryOf(portal, 1);

	const { body: session } = await portal.get("/projects/AP/sessions/1");
	assert.deepEqual(Object.keys(entry.session), Object.keys(session.session));
});

test("the Project answer, a session's own answer and the sessions answer carry no context", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await postModelRequest(portal, 1);
	await postShare(portal, 91);

	const answers = await Promise.all(
		["/projects/AP", "/projects/AP/sessions/1", "/projects/AP/sessions"].map(
			(path) => portal.get(path),
		),
	);

	const carrying = answers.filter(({ body }) =>
		JSON.stringify(body).includes('"context"'),
	);
	assert.deepEqual(carrying, []);
});
