import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	portalWithTwoSessions,
} from "./portal.ts";

function measure(inputBytes: number, resultBytes: number) {
	return { tool: "claim", inputBytes, resultBytes };
}

test("a measured tool call is answered with the session's overhead", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		"/projects/AP/sessions/1/tool-call",
		measure(27, 457),
	);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.overhead, {
		calls: 1,
		inputBytes: 27,
		resultBytes: 457,
		estimatedTokens: 121,
	});
});

test("a measured tool call is recorded as an event", async () => {
	const portal = await portalWithTwoSessions();

	await portal.post("/projects/AP/sessions/1/tool-call", measure(27, 457));

	assert.equal((await eventKinds(portal, "AP")).at(-1), "tool-call-measured");
});

test("a tool call is measured for a session that has handed off", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(
		"/projects/AP/sessions/1/tool-call",
		measure(27, 457),
	);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.overhead.calls, 1);
});

test("a tool call of a session that does not exist is refused as not found", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		"/projects/AP/sessions/3/tool-call",
		measure(27, 457),
	);

	assert.equal(answer.status, 404);
});

test("a tool call with a size that is not a whole number is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		"/projects/AP/sessions/1/tool-call",
		measure(2.5, 457),
	);

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"inputBytes"/);
});

test("a tool call with a size below 0 is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		"/projects/AP/sessions/1/tool-call",
		measure(27, -1),
	);

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"resultBytes"/);
});

test("a tool call without the tool's name is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/sessions/1/tool-call", {
		inputBytes: 27,
		resultBytes: 457,
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"tool"/);
});

test("a session is read with its overhead", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/tool-call", measure(27, 457));
	await portal.post("/projects/AP/sessions/1/tool-call", measure(3, 1));

	const answer = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(answer.body.overhead, {
		calls: 2,
		inputBytes: 30,
		resultBytes: 458,
		estimatedTokens: 122,
	});
});

test("a write through REST is not measured", async () => {
	const portal = await portalWithTwoSessions();

	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	assert.equal(
		(await eventKinds(portal, "AP")).includes("tool-call-measured"),
		false,
	);
});
