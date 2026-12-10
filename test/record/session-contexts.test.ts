import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import type { ReportedShare } from "../../src/record/session-contexts.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-09T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const OF_XY = "33333333-3333-4333-8333-333333333333";
const UNKNOWN = "44444444-4444-4444-8444-444444444444";

type Setup = {
	readonly record: PortalRecord;
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP with the task AP-1 and the sessions 1 and 2, opened at noon
// by the Claude Code sessions FIRST and SECOND, and the project XY with its
// session 1, opened at noon by OF_XY.
function recordWithSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first task", description: "" },
		api,
	);
	for (const [project, claudeCodeSessionId] of [
		["AP", FIRST],
		["AP", SECOND],
		["XY", OF_XY],
	] as const) {
		record.sessions.open({
			project,
			agent: "Claude Code",
			claudeCodeSessionId,
		});
	}
	return {
		record,
		atMinute: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

type ModelRequestReport = Extract<Report, { kind: "model-request" }>;

type Tokens = {
	readonly inputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
};

// 1 + 300 + 20 = 321 tokens in the context, and many more output tokens,
// which are not in it.
const SOME_TOKENS: Tokens = {
	inputTokens: 1,
	cacheReadTokens: 300,
	cacheCreationTokens: 20,
};

// A model request of the main agent, made so many minutes after noon.
function modelRequest(
	claudeCodeSessionId: string,
	minute: number,
	tokens: Tokens = SOME_TOKENS,
): ModelRequestReport {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: minute }),
		model: "claude-opus-5-5",
		effort: "high",
		outputTokens: 4000,
		costUsd: 0.01,
		durationMs: 1000,
		...tokens,
	};
}

function subAgentRequest(
	claudeCodeSessionId: string,
	minute: number,
	tokens: Tokens = SOME_TOKENS,
): ModelRequestReport {
	return {
		...modelRequest(claudeCodeSessionId, minute, tokens),
		subAgentId: "a1b2c3",
		subAgentType: "developer",
	};
}

// So many tokens in the context, all of them read from the cache.
function cached(tokens: number): Tokens {
	return { inputTokens: 0, cacheReadTokens: tokens, cacheCreationTokens: 0 };
}

function contextOf(record: PortalRecord, project: string, session: number) {
	return record.sessionContexts.getOf(project).get(session);
}

function contextEventsOf(record: PortalRecord, project: string) {
	return record.log
		.getEvents(project)
		.filter((event) => event.kind === "context-reported");
}

function share(claudeCodeSessionId: string, usedPercentage: number) {
	return { claudeCodeSessionId, usedPercentage };
}

// As the address does: the share's event is drafted, then added.
function recordShare(record: PortalRecord, reported: ReportedShare): void {
	record.log.addAll(record.sessionContexts.draftShare(reported));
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

test("a session with no model request and no share has no context", () => {
	const { record } = recordWithSessions();

	assert.equal(contextOf(record, "AP", 1), undefined);
});

test("the tokens are the input, the cache read and the cache creation tokens of the main agent's request", () => {
	const { record } = recordWithSessions();

	record.reports.take([modelRequest(FIRST, 1)]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 321 });
});

test("a request with no tokens in its context gives tokens of 0", () => {
	const { record } = recordWithSessions();

	record.reports.take([modelRequest(FIRST, 1, cached(0))]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 0 });
});

test("of several requests the one made last counts, whatever the order they arrived in", () => {
	const { record } = recordWithSessions();

	record.reports.take([
		modelRequest(FIRST, 8, cached(800)),
		modelRequest(FIRST, 5, cached(500)),
	]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 800 });
});

test("a request made last that arrives in a later batch counts", () => {
	const { record } = recordWithSessions();
	record.reports.take([modelRequest(FIRST, 5, cached(500))]);

	record.reports.take([modelRequest(FIRST, 8, cached(800))]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 800 });
});

test("of a thousand and more requests, arrived newest first, the one made last counts", () => {
	const { record } = recordWithSessions();
	const requests = Array.from({ length: 1_200 }, (_, second) => ({
		...modelRequest(FIRST, 0, cached(second)),
		madeAt: noon.add({ seconds: second }),
	})).reverse();

	record.reports.take(requests);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 1_199 });
});

test("after a compaction the smaller request made last counts", () => {
	const { record } = recordWithSessions();

	record.reports.take([
		modelRequest(FIRST, 4, cached(362_420)),
		modelRequest(FIRST, 5, cached(18_000)),
	]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 18_000 });
});

test("of two requests made at one moment the one recorded later counts", () => {
	const { record } = recordWithSessions();

	record.reports.take([
		modelRequest(FIRST, 4, cached(400)),
		modelRequest(FIRST, 4, cached(450)),
	]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 450 });
});

test("a sub-agent's request alone gives no context", () => {
	const { record } = recordWithSessions();

	record.reports.take([subAgentRequest(FIRST, 1)]);

	assert.equal(contextOf(record, "AP", 1), undefined);
});

test("a sub-agent's request made after the main agent's does not count", () => {
	const { record } = recordWithSessions();

	record.reports.take([
		modelRequest(FIRST, 1, cached(100)),
		subAgentRequest(FIRST, 2, cached(900)),
	]);

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 100 });
});

test("each session has the tokens of its own requests", () => {
	const { record } = recordWithSessions();

	record.reports.take([
		modelRequest(FIRST, 1, cached(100)),
		modelRequest(SECOND, 1, cached(200)),
	]);

	assert.deepEqual(
		[contextOf(record, "AP", 1), contextOf(record, "AP", 2)],
		[{ tokens: 100 }, { tokens: 200 }],
	);
});

test("a session of the same number in another project keeps its own context", () => {
	const { record } = recordWithSessions();

	record.reports.take([modelRequest(FIRST, 1)]);
	recordShare(record, share(FIRST, 40));

	assert.equal(contextOf(record, "XY", 1), undefined);
});

test("a share of a live session is recorded as done by it, with the share", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 91));

	const [event] = contextEventsOf(record, "AP");
	assert.deepEqual(
		{ actor: event?.actor, details: event?.details },
		{ actor: { kind: "session", session: 1 }, details: { share: 91 } },
	);
});

test("a share of a live session is drafted as one event, and nothing is recorded by the draft", () => {
	const { record } = recordWithSessions();

	const drafted = record.sessionContexts.draftShare(share(FIRST, 91));

	assert.deepEqual([drafted.length, contextEventsOf(record, "AP")], [1, []]);
});

test("a session with a share and no request has the share alone", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 91));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 91 });
});

test("a session with a request and a share has both", () => {
	const { record } = recordWithSessions();
	record.reports.take([modelRequest(FIRST, 1)]);

	recordShare(record, share(FIRST, 91));

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 321, share: 91 });
});

test("a share of 0 is recorded as 0", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 0));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 0 });
});

test("a share is rounded to a whole number, a half up", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 90.5));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 91 });
});

test("a share under a half is rounded down", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 90.49));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 90 });
});

test("a share of a half is rounded up to 1", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 0.5));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 1 });
});

test("a share over 100 is taken as it is", () => {
	const { record } = recordWithSessions();

	recordShare(record, share(FIRST, 1_250));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 1_250 });
});

test("the last share recorded counts", () => {
	const { record } = recordWithSessions();
	recordShare(record, share(FIRST, 91));

	recordShare(record, share(FIRST, 12));

	assert.deepEqual(contextOf(record, "AP", 1), { share: 12 });
});

test("a share that repeats the last one drafts no event", () => {
	const { record } = recordWithSessions();
	recordShare(record, share(FIRST, 91));

	const drafted = record.sessionContexts.draftShare(share(FIRST, 91));

	assert.deepEqual(drafted, []);
});

test("a share that rounds to the last one records nothing", () => {
	const { record } = recordWithSessions();
	recordShare(record, share(FIRST, 91));

	recordShare(record, share(FIRST, 91.4));

	assert.equal(contextEventsOf(record, "AP").length, 1);
});

test("a share that goes back to an older one is recorded each time it differs from the last", () => {
	const { record } = recordWithSessions();

	for (const used of [91, 90, 91, 91]) {
		recordShare(record, share(FIRST, used));
	}

	assert.deepEqual(
		contextEventsOf(record, "AP").map(({ details }) => details),
		[{ share: 91 }, { share: 90 }, { share: 91 }],
	);
});

test("a share the same as another session's last one is recorded", () => {
	const { record } = recordWithSessions();
	recordShare(record, share(FIRST, 91));

	recordShare(record, share(SECOND, 91));

	assert.deepEqual(contextOf(record, "AP", 2), { share: 91 });
});

test("a share of a Claude Code session with no session here drafts no event", () => {
	const { record } = recordWithSessions();
	const eventsBefore = record.log.getAllEvents().length;

	const drafted = record.sessionContexts.draftShare(share(UNKNOWN, 91));

	assert.deepEqual(
		[drafted, record.log.getAllEvents().length],
		[[], eventsBefore],
	);
});

test("a share goes to the session opened last with its Claude Code session id, in whichever project", () => {
	const { record } = recordWithSessions();
	record.sessions.open({
		project: "XY",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});

	recordShare(record, share(FIRST, 91));

	assert.deepEqual(
		[contextOf(record, "AP", 1), contextOf(record, "XY", 2)],
		[undefined, { share: 91 }],
	);
});

test("a share of a session that handed off drafts no event", () => {
	const { record } = recordWithSessions();
	record.handoffs.record(handoffBy(1));
	const eventsBefore = record.log.getAllEvents().length;

	const drafted = record.sessionContexts.draftShare(share(FIRST, 91));

	assert.deepEqual(
		[drafted, record.log.getAllEvents().length],
		[[], eventsBefore],
	);
});

test("a share records nothing when the session opened last with its id handed off, though an older one is live", () => {
	const { record } = recordWithSessions();
	const newer = record.sessions.open({
		project: "AP",
		agent: "Claude Code",
		claudeCodeSessionId: FIRST,
	});
	record.handoffs.record(handoffBy(newer));

	recordShare(record, share(FIRST, 91));

	assert.deepEqual(contextEventsOf(record, "AP"), []);
});

test("a share of a session found dead drafts no event, and leaves it dead", () => {
	const { record, atMinute } = recordWithSessions();
	atMinute(45);

	const drafted = record.sessionContexts.draftShare(share(FIRST, 91));

	assert.deepEqual([drafted, record.sessions.get("AP", 1).state], [[], "dead"]);
});

test("a share is no sign of life: its session is found dead 30 minutes after its last one", () => {
	const { record, atMinute } = recordWithSessions();
	atMinute(20);
	recordShare(record, share(FIRST, 91));

	atMinute(30);

	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

test("a share does not move its session's last sign of life", () => {
	const { record, atMinute } = recordWithSessions();
	atMinute(20);

	recordShare(record, share(FIRST, 91));

	assert.equal(
		record.sessions.get("AP", 1).lastSignOfLife.toString(),
		noon.toString(),
	);
});

test("a share in the log of a session found dead does not bring it back", () => {
	const { record, atMinute } = recordWithSessions();
	atMinute(45);

	record.log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "context-reported",
		details: { share: 91 },
	});

	assert.equal(record.sessions.get("AP", 1).state, "dead");
});

test("a share in the log of a session found dead is not listed in the feed as its coming back", () => {
	const { record, atMinute } = recordWithSessions();
	atMinute(45);

	record.log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "context-reported",
		details: { share: 91 },
	});

	const cameBack = record.activityFeed
		.getOf("AP")
		.filter((entry) => entry.what === "session-came-back");
	assert.deepEqual(cameBack, []);
});

test("a share in the log of a session found dead leaves its lapsed claim lapsed", () => {
	const { record, atMinute } = recordWithSessions();
	record.claims.begin({ item: "AP-1", session: 1 });
	atMinute(45);

	record.log.add({
		project: "AP",
		actor: { kind: "session", session: 1 },
		kind: "context-reported",
		details: { share: 91 },
	});

	assert.deepEqual(record.claims.getLapsed("AP"), [
		{ session: 1, item: "AP-1" },
	]);
});

test("a session that handed off keeps the context it had", () => {
	const { record } = recordWithSessions();
	record.reports.take([modelRequest(FIRST, 1)]);
	recordShare(record, share(FIRST, 91));

	record.handoffs.record(handoffBy(1));

	assert.deepEqual(contextOf(record, "AP", 1), { tokens: 321, share: 91 });
});

test("a project with no sessions has no contexts", () => {
	const { record } = recordWithSessions();
	record.projects.create({ key: "NEW", name: "A new project" }, api);

	assert.deepEqual([...record.sessionContexts.getOf("NEW")], []);
});

test("the contexts of a project that does not exist are refused", () => {
	const { record } = recordWithSessions();

	assert.throws(
		() => record.sessionContexts.getOf("NOPE"),
		UnknownProjectError,
	);
});
