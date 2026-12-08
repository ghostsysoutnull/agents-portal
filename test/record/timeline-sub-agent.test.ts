import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const CLAUDE_CODE_SESSION = "11111111-1111-4111-8111-111111111111";

test("a sub-agent at work again after an end made before the window has its run, started again and not finished", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	const api: Actor = { kind: "api" };
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
	});
	const subAgent = {
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
		subAgentId: "developer-1",
		subAgentType: "developer",
	};
	now = noon.add({ seconds: 400 });
	record.reports.take([
		{
			kind: "model-request",
			...subAgent,
			madeAt: noon.add({ seconds: 62 }),
			model: "claude-sonnet-5-5",
			inputTokens: 1,
			outputTokens: 1,
			cacheReadTokens: 0,
			cacheCreationTokens: 0,
			costUsd: 0,
			durationMs: 1_000,
		},
		{
			kind: "sub-agent-finished",
			...subAgent,
			madeAt: noon.add({ seconds: 80 }),
			model: "claude-sonnet-5-5",
		},
		{
			kind: "tool-run",
			claudeCodeSessionId: CLAUDE_CODE_SESSION,
			subAgentId: "developer-1",
			madeAt: noon.add({ seconds: 300 }),
			tool: "Edit",
			durationMs: 1_000,
			inputBytes: 1,
			resultBytes: 1,
		},
	]);

	const [lane] = record.timeline.getOf("AP", 2).sessions;
	const run = lane?.runs.find(({ subAgentId }) => subAgentId !== undefined);

	assert.deepEqual(
		[run?.startedAgainAt?.toString(), run?.finishedAt, run?.steps.length],
		["2026-12-04T12:04:59Z", undefined, 1],
	);
});
