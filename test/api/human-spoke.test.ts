import assert from "node:assert/strict";
import { test } from "node:test";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	toolResult,
	userPrompt,
} from "../telemetry/batches.ts";
import { noon, Portal } from "./portal.ts";

// Text only the human typed, to be looked for where it must not be.
const TYPED = "Words only the human typed, 4271.";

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

function atMinute(minute: number): Temporal.Instant {
	return noon.add({ minutes: minute });
}

// Prompts of session 1, each made at its minute with its text.
async function postPrompts(
	portal: Portal,
	...prompts: ReadonlyArray<readonly [number, string]>
): Promise<void> {
	await portal.postLogs(
		batchOf(
			...prompts.map(([minute, text]) => userPrompt(atMinute(minute), text)),
		),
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

test("a live session on activity spoke to the human last at its start", async () => {
	const portal = await portalWithLead();

	const entry = await activityEntryOf(portal, 1);

	assert.equal(entry.humanSpokeAt, noon.toString());
});

test("a live session on activity has the time the human's prompt was made", async () => {
	const portal = await portalWithLead();
	portal.atMinute(4);

	await postPrompts(portal, [3, "Go on."]);

	const entry = await activityEntryOf(portal, 1);
	assert.equal(entry.humanSpokeAt, atMinute(3).toString());
});

test("a live session on activity whose last prompt is not known has no humanSpokeAt", async () => {
	const portal = await portalWithLead();
	portal.atMinute(4);

	await postPrompts(portal, [2, "Go on."], [3, "<REDACTED>"]);

	const entry = await activityEntryOf(portal, 1);
	assert.equal("humanSpokeAt" in entry, false);
});

test("a lane of the timeline spoke to the human last at its start", async () => {
	const portal = await portalWithLead();

	const lane = await laneOf(portal, 1);

	assert.equal(lane.humanSpokeAt, noon.toString());
});

test("a lane of the timeline has the time the human's prompt was made", async () => {
	const portal = await portalWithLead();
	portal.atMinute(4);

	await postPrompts(portal, [3, "Go on."]);

	const lane = await laneOf(portal, 1);
	assert.equal(lane.humanSpokeAt, atMinute(3).toString());
});

test("a lane of the timeline whose last prompt is not known has no humanSpokeAt", async () => {
	const portal = await portalWithLead();
	portal.atMinute(4);

	await postPrompts(portal, [3, "<REDACTED>"]);

	const lane = await laneOf(portal, 1);
	assert.equal("humanSpokeAt" in lane, false);
});

test("each live session on activity has its own humanSpokeAt", async () => {
	const portal = await portalWithLead();
	portal.atMinute(2);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	portal.atMinute(4);

	await postPrompts(portal, [3, "Go on."]);

	const { body } = await portal.get("/projects/AP/activity");
	assert.deepEqual(
		body.sessions.map((entry: { humanSpokeAt: string }) => entry.humanSpokeAt),
		[atMinute(3).toString(), atMinute(2).toString()],
	);
});

test("the session of an activity entry gains nothing", async () => {
	const portal = await portalWithLead();

	const entry = await activityEntryOf(portal, 1);

	const { body: session } = await portal.get("/projects/AP/sessions/1");
	assert.deepEqual(Object.keys(entry.session), Object.keys(session.session));
});

test("the Project answer, a session's own answer and the sessions answer carry no humanSpokeAt", async () => {
	const portal = await portalWithLead();

	const answers = await Promise.all(
		["/projects/AP", "/projects/AP/sessions/1", "/projects/AP/sessions"].map(
			(path) => portal.get(path),
		),
	);

	const carrying = answers.filter(({ body }) =>
		JSON.stringify(body).includes("humanSpokeAt"),
	);
	assert.deepEqual(carrying, []);
});

test("a prompt's text is in no event and in no log line", async () => {
	const portal = await portalWithLead();

	await postPrompts(portal, [1, TYPED]);

	const { body } = await portal.get("/projects/AP/events");
	const kept = [JSON.stringify(body), ...portal.loggedLines()];
	assert.deepEqual(
		kept.filter((text) => text.includes(TYPED)),
		[],
	);
});

test("a recorded prompt holds when it was made and whose it is, and not the prompt's length", async () => {
	const portal = await portalWithLead();

	await postPrompts(portal, [1, TYPED]);

	const { body } = await portal.get("/projects/AP/events");
	const prompt = body.events.find(
		(event: { kind: string }) => event.kind === "prompt-reported",
	);
	assert.deepEqual(Object.keys(prompt.details).sort(), ["from", "madeAt"]);
});

test("a recorded prompt is counted among the recorded in the batch's line", async () => {
	const portal = await portalWithLead();

	await postPrompts(portal, [1, "Go on."], [2, "<REDACTED>"]);

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 reports AP session 1: 2 recorded, 0 dropped",
	]);
});

test("a session's own prompt is counted in no line", async () => {
	const portal = await portalWithLead();

	await postPrompts(portal, [1, "<task-notification>"]);

	assert.deepEqual(portal.loggedLines(), []);
});

test("a session's own prompt beside a recorded report leaves the batch's line as without it", async () => {
	const portal = await portalWithLead();

	await portal.postLogs(
		batchOf(toolResult(), userPrompt(atMinute(1), '<agent-message from="a">')),
	);

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 reports AP session 1: 1 recorded, 0 dropped",
	]);
});

test("a session's own prompt does not bring back a session found dead", async () => {
	const portal = await portalWithLead();
	portal.atMinute(45);

	await postPrompts(portal, [44, "<task-notification>"]);

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "dead");
});

test("a prompt of the human's brings back a session found dead", async () => {
	const portal = await portalWithLead();
	portal.atMinute(45);

	await postPrompts(portal, [44, "Are you there?"]);

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "live");
});

test("a prompt that is not known brings back a session found dead", async () => {
	const portal = await portalWithLead();
	portal.atMinute(45);

	await postPrompts(portal, [44, "<REDACTED>"]);

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "live");
});
