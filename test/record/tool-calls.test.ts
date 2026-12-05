import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the sessions 1 and 2, opened at noon by the Claude Code
// sessions FIRST and SECOND.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const claudeCodeSessionId of [FIRST, SECOND]) {
		record.sessions.open({
			project: "AP",
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		...record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

// A call of the `claim` tool by a session of AP, of so many bytes.
function call(session: number, inputBytes: number, resultBytes: number) {
	return { project: "AP", session, tool: "claim", inputBytes, resultBytes };
}

// A model request of 100 tokens, made so many minutes after noon.
function modelRequest(
	claudeCodeSessionId: string,
	minute: number,
	subAgent:
		| { subAgentId: string; subAgentType: string }
		| undefined = undefined,
): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: 30_000,
		...subAgent,
	};
}

function handoffBy(session: number) {
	return {
		project: "AP",
		session,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

test("a session with no measured call has no overhead", () => {
	const record = recordWithSessions();

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.deepEqual(overhead, {
		calls: 0,
		inputBytes: 0,
		resultBytes: 0,
		estimatedTokens: 0,
	});
});

test("a measured call is recorded as an event done by its session", () => {
	const record = recordWithSessions();

	record.toolCalls.measure(call(1, 27, 456));

	const last = record.log.getEvents("AP").at(-1);
	assert.deepEqual(
		[last?.kind, last?.actor, last?.details],
		[
			"tool-call-measured",
			{ kind: "session", session: 1 },
			{ tool: "claim", inputBytes: 27, resultBytes: 456 },
		],
	);
});

test("the overhead adds up the calls of the session and their bytes", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 27, 456));
	record.toolCalls.measure(call(1, 3, 44));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.deepEqual(
		[overhead.calls, overhead.inputBytes, overhead.resultBytes],
		[2, 30, 500],
	);
});

test("another session's calls are not in the overhead", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(2, 27, 456));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.calls, 0);
});

test("4 bytes of input and result make one estimated token", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 100, 300));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedTokens, 100);
});

test("the estimated tokens are rounded up", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 23, 131));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedTokens, 39);
});

test("the bytes are added up before they are rounded to tokens", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 1, 1));
	record.toolCalls.measure(call(1, 1, 1));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedTokens, 1);
});

test("a session with no usage has no estimated share", () => {
	const record = recordWithSessions();
	record.toolCalls.measure(call(1, 100, 300));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal("estimatedShare" in overhead, false);
});

test("the estimated share is the estimated tokens over the session's tokens of all four kinds", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4)]);
	record.toolCalls.measure(call(1, 10, 30));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedShare, 0.1);
});

test("a sub-agent's tokens are part of the session's tokens", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([
		modelRequest(FIRST, 3),
		modelRequest(FIRST, 4, {
			subAgentId: "explore-1",
			subAgentType: "Explore",
		}),
	]);
	record.toolCalls.measure(call(1, 10, 30));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedShare, 0.05);
});

test("another session's tokens are not part of the session's tokens", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 3), modelRequest(SECOND, 4)]);
	record.toolCalls.measure(call(1, 10, 30));

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedShare, 0.1);
});

test("a session with usage and no measured call has an estimated share of 0", () => {
	const record = recordWithSessions();
	record.atMinute(5);
	record.reports.take([modelRequest(FIRST, 4)]);

	const overhead = record.toolCalls.getOverheadOf("AP", 1);

	assert.equal(overhead.estimatedShare, 0);
});

test("measuring a call of a session that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.throws(
		() => record.toolCalls.measure(call(3, 27, 456)),
		UnknownSessionError,
	);
});

test("the overhead of a session that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.throws(
		() => record.toolCalls.getOverheadOf("AP", 3),
		UnknownSessionError,
	);
});

test("a measured call is not a sign of life of its session", () => {
	const record = recordWithSessions();
	record.atMinute(20);
	record.toolCalls.measure(call(1, 27, 456));

	record.atMinute(30);

	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

test("a measured call does not move its session's last sign of life", () => {
	const record = recordWithSessions();
	record.atMinute(20);

	record.toolCalls.measure(call(1, 27, 456));

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		"2026-12-04T12:00:00Z",
	);
});

test("a dead session stays dead when one of its calls is measured", () => {
	const record = recordWithSessions();
	record.atMinute(30);

	record.toolCalls.measure(call(1, 27, 456));

	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

test("a dead session whose call was measured still gets its claim back at its next sign of life", () => {
	const record = recordWithSessions();
	const item = record.claims.beginOnNewItem(
		{ project: "AP", kind: "task", title: "A task", description: "" },
		1,
	);
	record.atMinute(30);
	record.toolCalls.measure(call(1, 27, 456));

	const answer = record.signsOfLife.record({ project: "AP", session: 1 });

	assert.deepEqual(answer, { cameBack: true, item, regained: true });
});

test("a measured call of a dead session is not listed in the feed as its coming back", () => {
	const record = recordWithSessions();
	record.atMinute(30);

	record.toolCalls.measure(call(1, 27, 456));

	const cameBack = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "session-came-back");
	assert.deepEqual(cameBack, []);
});

test("a call measured after the handoff is in the overhead", () => {
	const record = recordWithSessions();
	record.handoffs.record(handoffBy(1));

	record.toolCalls.measure(call(1, 500, 60));

	assert.equal(record.toolCalls.getOverheadOf("AP", 1).calls, 1);
});

test("a session stays ended when a call is measured after its handoff", () => {
	const record = recordWithSessions();
	record.handoffs.record(handoffBy(1));
	record.toolCalls.measure(call(1, 500, 60));

	record.atMinute(40);

	assert.equal(record.sessions.get("AP", 1).state, "ended");
});

test("a session that handed off is not found dead after a call measured later", () => {
	const record = recordWithSessions();
	record.handoffs.record(handoffBy(1));
	record.handoffs.record(handoffBy(2));
	record.toolCalls.measure(call(1, 500, 60));

	record.atMinute(40);

	const found = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "session-found-dead");
	assert.deepEqual(found, []);
});

test("a measured call is not listed in the feed", () => {
	const record = recordWithSessions();
	const before = record.activityFeed.getOf("AP").length;

	record.toolCalls.measure(call(1, 27, 456));

	assert.equal(record.activityFeed.getOf("AP").length, before);
});

test("measuring a call in a project that does not exist is refused", () => {
	const record = recordWithSessions();

	assert.throws(
		() => record.toolCalls.measure({ ...call(1, 27, 456), project: "XY" }),
		UnknownProjectError,
	);
});
