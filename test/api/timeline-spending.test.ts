import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

const TIMELINE = "/projects/AP/timeline";

// A portal whose session 1 is led by the fixture's Claude Code session, with
// the clock at 16:12 of the day the fixture batches were made.
async function portalWithLeader(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atTimeAfterNoon({ hours: 28, minutes: 12 });
	return portal;
}

test("the answer's spending says its 60 seconds, then its figure of now and its trace", async () => {
	const portal = await portalWithLeader();
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:11:07Z"))),
	);

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(
		[
			Object.keys(body.spending),
			body.spending.seconds,
			Object.keys(body.spending.now),
			body.spending.now.requests,
		],
		[
			["seconds", "now", "trace"],
			60,
			["costUsd", "outputTokens", "requests"],
			1,
		],
	);
	assert.equal(body.spending.trace.at(0).at, "2026-12-05T16:11:10Z");
});

test("the spending stands after stepSeconds and before sessions, and in a lane after questions", async () => {
	const portal = await portalWithLeader();
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:11:07Z"))),
	);

	const { body } = await portal.get(TIMELINE);

	const keys = Object.keys(body);
	assert.deepEqual(keys.slice(keys.indexOf("stepSeconds")), [
		"stepSeconds",
		"spending",
		"sessions",
	]);
	assert.deepEqual(Object.keys(body.sessions[0]).slice(-2), [
		"questions",
		"spending",
	]);
});

test("a project with no model request is answered with a figure of 0 and an empty trace", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(TIMELINE);

	assert.deepEqual(body.spending, {
		seconds: 60,
		now: { costUsd: 0, outputTokens: 0, requests: 0 },
		trace: [],
	});
});

test("a lane of a session with no model request has no spending", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(TIMELINE);

	assert.equal("spending" in body.sessions[0], false);
});
