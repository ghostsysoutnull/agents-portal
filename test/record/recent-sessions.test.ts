import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import type { Report } from "../../src/record/reports.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const EXPLORE = { subAgentId: "explore-1", subAgentType: "Explore" };

const MINUTE = 60_000;

type Setup = PortalRecord & {
	// Moves the clock to so many minutes after noon.
	readonly atMinute: (minutes: number) => void;
};

// The project AP has the task AP-1, and the sessions 1 and 2, opened at noon
// by the Claude Code sessions FIRST and SECOND.
function recordWithTwoSessions(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.workItems.create(
		{ project: "AP", kind: "task", title: "The first task", description: "" },
		api,
	);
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

// A model request under way from one minute after noon to another.
// biome-ignore lint/complexity/useMaxParams: a test reads best as who, from when, to when.
function modelRequest(
	claudeCodeSessionId: string,
	from: number,
	to: number,
	subAgent: object = {},
): Report {
	return {
		kind: "model-request",
		claudeCodeSessionId,
		madeAt: noon.add({ minutes: to }),
		model: "claude-sonnet-5-5",
		effort: "medium",
		inputTokens: 10,
		outputTokens: 20,
		cacheReadTokens: 30,
		cacheCreationTokens: 40,
		costUsd: 0.25,
		durationMs: (to - from) * MINUTE,
		...subAgent,
	};
}

// The recent sessions of AP, each as its number and the requests of its usage.
function requestsBySession({ recentSessions }: Setup) {
	return recentSessions.getOf("AP", 20).map(({ session, usage }) => ({
		session: session.number,
		requests: usage.map((total) => total.requests),
	}));
}

test("the recent sessions are newest first by number", () => {
	const { recentSessions } = recordWithTwoSessions();

	const numbers = recentSessions
		.getOf("AP", 20)
		.map(({ session }) => session.number);

	assert.deepEqual(numbers, [2, 1]);
});

test("only as many recent sessions as asked for are given, the newest", () => {
	const { recentSessions } = recordWithTwoSessions();

	const numbers = recentSessions
		.getOf("AP", 1)
		.map(({ session }) => session.number);

	assert.deepEqual(numbers, [2]);
});

test("a session's usage is the totals of all its runs, a sub-agent's included", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);

	setup.reports.take([
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 2, 3, EXPLORE),
	]);

	const [, first] = setup.recentSessions.getOf("AP", 20);
	const totals = first?.usage.map(({ model, effort, requests, costUsd }) => ({
		model,
		effort,
		requests,
		costUsd,
	}));
	assert.deepEqual(totals, [
		{ model: "claude-sonnet-5-5", effort: "medium", requests: 2, costUsd: 0.5 },
	]);
});

test("another session's runs are left out of a session's usage", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);

	setup.reports.take([
		modelRequest(FIRST, 1, 2),
		modelRequest(SECOND, 1, 2),
		modelRequest(SECOND, 2, 3),
	]);

	assert.deepEqual(requestsBySession(setup), [
		{ session: 2, requests: [2] },
		{ session: 1, requests: [1] },
	]);
});

test("a session's last report is the latest of its runs' last reports", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);

	setup.reports.take([
		modelRequest(FIRST, 1, 2),
		modelRequest(FIRST, 5, 6, EXPLORE),
		modelRequest(FIRST, 3, 4),
	]);

	const [, first] = setup.recentSessions.getOf("AP", 20);
	assert.equal(first?.lastReportAt?.toString(), "2026-12-04T12:06:00Z");
});

test("a session's last report is its main run's when that reported after its sub-agent", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);

	setup.reports.take([
		modelRequest(FIRST, 1, 2, EXPLORE),
		modelRequest(FIRST, 7, 8),
	]);

	const [, first] = setup.recentSessions.getOf("AP", 20);
	assert.equal(first?.lastReportAt?.toString(), "2026-12-04T12:08:00Z");
});

test("a session none of whose runs reported has no usage and no last report", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);

	setup.reports.take([modelRequest(SECOND, 1, 2)]);

	const [, first] = setup.recentSessions.getOf("AP", 20);
	assert.deepEqual(first?.usage, []);
	assert.equal(first !== undefined && "lastReportAt" in first, false);
});

test("a session's time is the time its own reading gives it", () => {
	const setup = recordWithTwoSessions();
	setup.claims.begin({ item: "AP-1", session: 1 });
	setup.atMinute(10);

	setup.reports.take([modelRequest(FIRST, 2, 5), modelRequest(SECOND, 1, 9)]);

	const [, first] = setup.recentSessions.getOf("AP", 20);
	assert.equal(first?.time.workingMs, 3 * MINUTE);
	assert.deepEqual(first?.time, setup.times.getOfSession("AP", 1));
});

test("the recent sessions of a project that does not exist are refused", () => {
	const { recentSessions } = recordWithTwoSessions();

	const readUnknown = () => recentSessions.getOf("XY", 20);

	assert.throws(readUnknown, UnknownProjectError);
});

test("every session of a project is given, by number, the first first", () => {
	const { recentSessions } = recordWithTwoSessions();

	const numbers = recentSessions
		.getAll("AP")
		.map(({ session }) => session.number);

	assert.deepEqual(numbers, [1, 2]);
});

test("a session reads the same among every session as among the recent ones", () => {
	const setup = recordWithTwoSessions();
	setup.atMinute(10);
	setup.reports.take([modelRequest(FIRST, 1, 2), modelRequest(SECOND, 3, 4)]);

	const every = setup.recentSessions.getAll("AP");

	assert.equal(
		JSON.stringify(every.toReversed()),
		JSON.stringify(setup.recentSessions.getOf("AP", 20)),
	);
});

test("every session of a project that does not exist is refused", () => {
	const { recentSessions } = recordWithTwoSessions();

	const readUnknown = () => recentSessions.getAll("XY");

	assert.throws(readUnknown, UnknownProjectError);
});
