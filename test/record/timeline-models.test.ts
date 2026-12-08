import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const CLAUDE_CODE_SESSION = "11111111-1111-4111-8111-111111111111";

type Request = {
	model: string;
	effort?: string;
	second: number;
	subAgentId?: string;
};

function reportOf({ model, effort, second, subAgentId }: Request): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
		madeAt: noon.add({ seconds: second }),
		model,
		...(effort === undefined ? {} : { effort }),
		...(subAgentId === undefined
			? {}
			: { subAgentId, subAgentType: "developer" }),
		inputTokens: 1,
		outputTokens: 1,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd: 0,
		durationMs: 1_000,
	};
}

// The models of the main run of a live session that made the requests given.
function modelsOfRunWith(requests: readonly Request[], nowSecond = 60) {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
	});
	now = noon.add({ seconds: nowSecond });
	record.reports.take(requests.map(reportOf));
	const [lane] = record.timeline.getOf("AP", 2).sessions;
	return lane?.runs.find(
		(run) =>
			(run.subAgentId === undefined) ===
			(requests[0]?.subAgentId === undefined),
	)?.models;
}

test("a run that made no model request has no models", () => {
	assert.deepEqual(modelsOfRunWith([]), []);
});

test("a run has each model and effort with its requests, the one with the most requests first", () => {
	const models = modelsOfRunWith([
		{ model: "claude-haiku-5-5", effort: "low", second: 1 },
		{ model: "claude-sonnet-5-5", effort: "medium", second: 2 },
		{ model: "claude-sonnet-5-5", effort: "medium", second: 3 },
	]);

	assert.deepEqual(models, [
		{ model: "claude-sonnet-5-5", effort: "medium", requests: 2 },
		{ model: "claude-haiku-5-5", effort: "low", requests: 1 },
	]);
});

test("models with as many requests stand in the order of the run's usage", () => {
	const models = modelsOfRunWith([
		{ model: "claude-haiku-5-5", effort: "low", second: 1 },
		{ model: "claude-sonnet-5-5", effort: "medium", second: 2 },
	]);

	assert.deepEqual(
		models?.map(({ model }) => model),
		["claude-haiku-5-5", "claude-sonnet-5-5"],
	);
});

test("a model with no effort known has no effort key, and its own place besides the same model with one", () => {
	const models = modelsOfRunWith([
		{ model: "claude-sonnet-5-5", second: 1 },
		{ model: "claude-sonnet-5-5", effort: "high", second: 2 },
		{ model: "claude-sonnet-5-5", effort: "high", second: 3 },
	]);

	assert.deepEqual(models, [
		{ model: "claude-sonnet-5-5", effort: "high", requests: 2 },
		{ model: "claude-sonnet-5-5", requests: 1 },
	]);
});

test("a run's models count its whole run, a request before the window too", () => {
	const models = modelsOfRunWith(
		[{ model: "claude-sonnet-5-5", effort: "medium", second: 1 }],
		3600,
	);

	assert.deepEqual(models, [
		{ model: "claude-sonnet-5-5", effort: "medium", requests: 1 },
	]);
});

test("a sub-agent's run has its own models", () => {
	const models = modelsOfRunWith([
		{ model: "claude-haiku-5-5", second: 1, subAgentId: "developer-1" },
	]);

	assert.deepEqual(models, [{ model: "claude-haiku-5-5", requests: 1 }]);
});
