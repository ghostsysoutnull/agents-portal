import assert from "node:assert/strict";
import { test } from "node:test";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	fixtureBatch,
	toolResult,
} from "../telemetry/batches.ts";
import { Portal } from "./portal.ts";

const REPORT_KINDS = [
	"model-request-reported",
	"tool-run-reported",
	"sub-agent-finished",
];

// The details each kind of report event may hold, as the design lists them.
const DETAILS_OF_KIND: Readonly<Record<string, readonly string[]>> = {
	"model-request-reported": [
		"madeAt",
		"model",
		"effort",
		"inputTokens",
		"outputTokens",
		"cacheReadTokens",
		"cacheCreationTokens",
		"costUsd",
		"durationMs",
		"subAgentId",
		"subAgentType",
	],
	"tool-run-reported": [
		"madeAt",
		"tool",
		"durationMs",
		"inputBytes",
		"resultBytes",
		"subAgentId",
	],
	"sub-agent-finished": ["madeAt", "subAgentId", "subAgentType", "model"],
};

type ReportEvent = {
	readonly kind: string;
	readonly actor: object;
	readonly details: object;
};

// A portal with the project AP and its session 1, opened by the Claude Code
// session of the fixture batches.
async function portalWithLead(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	return portal;
}

async function postFixtures(portal: Portal): Promise<void> {
	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));
}

async function reportEventsOf(portal: Portal): Promise<ReportEvent[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.filter((event: ReportEvent) =>
		REPORT_KINDS.includes(event.kind),
	);
}

test("telemetry sent to a host that is not the portal's own is refused", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://evil.example:4270/v1/logs", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(fixtureBatch("first-batch")),
	});

	assert.equal(answer.status, 403);
});

test("telemetry that is not JSON is refused", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://127.0.0.1:4270/v1/logs", {
		method: "POST",
		headers: { "content-type": "application/x-protobuf" },
		body: JSON.stringify(fixtureBatch("first-batch")),
	});

	assert.equal(answer.status, 415);
});

test("a batch is answered with an empty object even when all of it is dropped", async () => {
	const portal = new Portal();

	const answer = await portal.postLogs(fixtureBatch("first-batch"));

	assert.deepEqual(answer, { status: 200, body: {} });
});

test("a body that is not a batch of logs is refused as input that does not fit", async () => {
	const portal = new Portal();

	const answer = await portal.postLogs({ logs: [] });

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /resourceLogs/);
});

test("a real session's batches become its report events, in their order", async () => {
	const portal = await portalWithLead();

	await postFixtures(portal);

	assert.deepEqual(
		(await reportEventsOf(portal)).map((event) => event.kind),
		[
			"model-request-reported",
			"tool-run-reported",
			"model-request-reported",
			"tool-run-reported",
			"model-request-reported",
			"sub-agent-finished",
			"tool-run-reported",
			"model-request-reported",
		],
	);
});

test("a real session's report events are done by the session that took the lead", async () => {
	const portal = await portalWithLead();

	await postFixtures(portal);

	const actors = (await reportEventsOf(portal)).map((event) => event.actor);
	const firstSession = { kind: "session", session: 1 };
	assert.deepEqual(actors, Array(actors.length).fill(firstSession));
});

test("a report that lacks something the portal takes is dropped and the rest of its batch recorded", async () => {
	const portal = await portalWithLead();
	const { tool_name: _toolName, ...withoutTool } = toolResult();

	await portal.postLogs(batchOf(withoutTool, toolResult()));

	assert.equal((await reportEventsOf(portal)).length, 1);
});

test("no report event holds the human's email", async () => {
	const portal = await portalWithLead();

	await postFixtures(portal);

	const { body } = await portal.get("/projects/AP/events");
	assert.doesNotMatch(JSON.stringify(body), /human@example\.com/);
});

test("no report event holds a detail the design does not list", async () => {
	const portal = await portalWithLead();

	await postFixtures(portal);

	const unlisted = (await reportEventsOf(portal)).flatMap((event) =>
		Object.keys(event.details).filter(
			(key) => !DETAILS_OF_KIND[event.kind]?.includes(key),
		),
	);
	assert.deepEqual(unlisted, []);
});
