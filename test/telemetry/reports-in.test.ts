import assert from "node:assert/strict";
import { test } from "node:test";
import type { Report } from "../../src/record/reports.ts";
import { LogsBatch } from "../../src/telemetry/logs-batch.ts";
import { reportsIn } from "../../src/telemetry/reports-in.ts";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	type FixtureName,
	fixtureBatch,
	toolResult,
} from "./batches.ts";

function reportsOf(body: object): Report[] {
	return reportsIn(LogsBatch.parse(body));
}

function reportsOfFixtures(): Report[] {
	const names: FixtureName[] = ["first-batch", "second-batch"];
	return names.flatMap((name) => reportsOf(fixtureBatch(name)));
}

function modelRequestsOf(reports: readonly Report[]) {
	return reports.flatMap((report) =>
		report.kind === "model-request" ? [report] : [],
	);
}

function sum(numbers: readonly number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}

test("of a real session's batches, only prompts, model requests, tool runs and a sub-agent's end are taken", () => {
	const reports = reportsOfFixtures();

	assert.deepEqual(
		reports.map((report) => report.kind),
		[
			"prompt",
			"model-request",
			"tool-run",
			"model-request",
			"tool-run",
			"model-request",
			"sub-agent-finished",
			"tool-run",
			"model-request",
		],
	);
});

test("the model requests add up to the tokens Claude Code reported for the session", () => {
	const requests = modelRequestsOf(reportsOfFixtures());

	assert.deepEqual(
		{
			input: sum(requests.map((request) => request.inputTokens)),
			output: sum(requests.map((request) => request.outputTokens)),
			cacheRead: sum(requests.map((request) => request.cacheReadTokens)),
			cacheCreation: sum(
				requests.map((request) => request.cacheCreationTokens),
			),
		},
		{ input: 8, output: 720, cacheRead: 55588, cacheCreation: 30697 },
	);
});

test("the model requests add up to the cost Claude Code reported for the session", () => {
	const requests = modelRequestsOf(reportsOfFixtures());

	const costUsd = sum(requests.map((request) => request.costUsd));

	assert.equal(costUsd.toFixed(9), "0.005781455");
});

test("every report names the Claude Code session it came from", () => {
	const sessionIds = new Set(
		reportsOfFixtures().map((report) => report.claudeCodeSessionId),
	);

	assert.deepEqual([...sessionIds], [FIXTURE_SESSION_ID]);
});

test("a model request is taken with what the portal keeps of it", () => {
	const [request] = modelRequestsOf(reportsOf(fixtureBatch("first-batch")));

	assert.deepEqual(
		{ ...request, madeAt: request?.madeAt.toString() },
		{
			kind: "model-request",
			claudeCodeSessionId: FIXTURE_SESSION_ID,
			madeAt: "2026-12-05T16:11:13.322Z",
			model: "claude-haiku-5-5",
			effort: "medium",
			inputTokens: 2,
			outputTokens: 377,
			cacheReadTokens: 13400,
			cacheCreationTokens: 13057,
			costUsd: 0.0029341,
			durationMs: 2525,
		},
	);
});

test("a model request of a sub-agent names the sub-agent and its type", () => {
	const subAgents = modelRequestsOf(reportsOfFixtures()).flatMap((request) =>
		request.subAgentId === undefined
			? []
			: [[request.subAgentId, request.subAgentType]],
	);

	assert.deepEqual(subAgents, [
		["abfbfc96b834fdacd", "Explore"],
		["abfbfc96b834fdacd", "Explore"],
	]);
});

test("a tool run with its whole numbers written as text is taken", () => {
	const [toolRun] = reportsOf(batchOf(toolResult()));

	assert.deepEqual(
		{ ...toolRun, madeAt: toolRun?.madeAt.toString() },
		{
			kind: "tool-run",
			claudeCodeSessionId: FIXTURE_SESSION_ID,
			madeAt: "2026-12-05T16:11:13.37Z",
			tool: "Bash",
			durationMs: 60,
			inputBytes: 64,
			resultBytes: 11,
		},
	);
});

test("a whole number given as an int value in text is taken", () => {
	const [toolRun] = reportsOf(
		batchOf({ ...toolResult(), duration_ms: { intValue: "12" } }),
	);

	assert.equal(toolRun?.kind === "tool-run" && toolRun.durationMs, 12);
});

test("a whole number given as an int value is taken", () => {
	const [toolRun] = reportsOf(
		batchOf({ ...toolResult(), duration_ms: { intValue: 12 } }),
	);

	assert.equal(toolRun?.kind === "tool-run" && toolRun.durationMs, 12);
});

test("a report whose whole number is not a whole number is dropped", () => {
	const reports = reportsOf(
		batchOf({ ...toolResult(), duration_ms: { stringValue: "12.5" } }),
	);

	assert.deepEqual(reports, []);
});

test("a report that lacks something the portal takes is dropped and the rest of its batch kept", () => {
	const { tool_name: _toolName, ...withoutTool } = toolResult();

	const reports = reportsOf(batchOf(withoutTool, toolResult()));

	assert.equal(reports.length, 1);
});

test("a report of a kind the portal does not take is dropped", () => {
	const reports = reportsOf(
		batchOf({ ...toolResult(), "event.name": { stringValue: "user_prompt" } }),
	);

	assert.deepEqual(reports, []);
});

test("a report without a time it was made is dropped", () => {
	const reports = reportsOf(
		batchOf({
			...toolResult(),
			"event.timestamp": { stringValue: "yesterday" },
		}),
	);

	assert.deepEqual(reports, []);
});

test("a body that is not a batch of logs does not fit", () => {
	const parsed = LogsBatch.safeParse({ logs: [] });

	assert.equal(parsed.success, false);
});
