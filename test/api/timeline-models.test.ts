import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	subAgentRequest,
} from "../telemetry/batches.ts";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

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

test("a run is answered with the models it made requests with, over the whole run", async () => {
	const portal = await portalWithReports();
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:11:07Z"))),
	);

	const { body } = await portal.get("/projects/AP/timeline");

	assert.deepEqual(body.sessions[0].runs[0].models, [
		{ model: "claude-haiku-5-5", effort: "medium", requests: 1 },
	]);
});

test("a run with no model request is answered with no models", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const { body } = await portal.get("/projects/AP/timeline");

	assert.deepEqual(body.sessions[0].runs[0].models, []);
});

test("a run's models count its whole run, a request before the window too", async () => {
	const portal = await portalWithReports();
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:00:00Z"))),
	);

	const { body } = await portal.get("/projects/AP/timeline?minutes=2");

	assert.deepEqual(body.sessions[0].runs[0].models, [
		{ model: "claude-haiku-5-5", effort: "medium", requests: 1 },
	]);
	assert.deepEqual(body.sessions[0].runs[0].steps, []);
});

test("a sub-agent's run is answered with its own models", async () => {
	const portal = await portalWithReports();
	await portal.postLogs(
		batchOf(
			subAgentRequest(
				Temporal.Instant.from("2026-12-05T16:11:50Z"),
				"a1",
				"Explore",
			),
		),
	);

	const { body } = await portal.get("/projects/AP/timeline");

	const [main, subAgent] = body.sessions[0].runs;
	assert.deepEqual(
		[main.models, subAgent.models],
		[[], [{ model: "claude-haiku-5-5", effort: "medium", requests: 1 }]],
	);
});
