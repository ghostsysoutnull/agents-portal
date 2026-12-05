import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };
const CLAUDE_CODE_SESSION = "11111111-1111-4111-8111-111111111111";
const MINUTE = 60_000;

// A model request of the developer, under way from one minute after noon to
// another.
function developerRequest(from: number, to: number): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
		subAgentId: "dev-1",
		subAgentType: "developer",
	};
}

test("a sub-agent began with the request it made first, not the one reported first", () => {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		api,
	);
	record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: CLAUDE_CODE_SESSION,
	});
	record.claims.begin({ item: "AP-1", session: 1 });
	now = noon.add({ minutes: 5 });
	record.findings.record(
		{
			item: "AP-1",
			foundBy: "reviewer",
			countsAgainst: "developer",
			text: "A fault.",
		},
		api,
	);
	now = noon.add({ minutes: 9 });

	record.reports.take([developerRequest(6, 8), developerRequest(1, 3)]);

	const { usage, workingMs } = record.rework.getOfWorkItem("AP-1");
	assert.deepEqual(
		[usage.map(({ requests }) => requests), workingMs],
		[[1], 2 * MINUTE],
	);
});
