import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	fixtureBatch,
} from "../telemetry/batches.ts";
import { handoffSections, noon, Portal, task } from "./portal.ts";

const FIXTURE_SUB_AGENT = "abfbfc96b834fdacd";

type UsageTotal = {
	readonly requests: number;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
};

// A portal with the project AP, its tasks AP-1 and AP-2, and its session 1,
// opened at noon by the Claude Code session of the fixture batches.
async function portalWithLead(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/items", task("The second task"));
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

// Session 1 claims AP-1 at minute 5. Of the two model requests that arrive at
// minute 7, the one made at minute 2 belongs to no work item and the one made
// at minute 6 to AP-1.
async function portalWithUsageInAndOutOfClaim(): Promise<Portal> {
	const portal = await portalWithLead();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(7);
	await portal.postLogs(
		batchOf(
			apiRequest(noon.add({ minutes: 2 })),
			apiRequest(noon.add({ minutes: 6 })),
		),
	);
	return portal;
}

function tokensOf(total: UsageTotal) {
	const { requests, inputTokens, outputTokens } = total;
	const { cacheReadTokens, cacheCreationTokens } = total;
	return {
		requests,
		inputTokens,
		outputTokens,
		cacheReadTokens,
		cacheCreationTokens,
	};
}

test("a session's answer has its main run and its sub-agent's run, with their totals", async () => {
	const portal = await portalWithLead();
	await postFixtures(portal);

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(
		body.runs.map((run: { subAgentId?: string; usage: UsageTotal[] }) => [
			run.subAgentId,
			run.usage.map(tokensOf),
		]),
		[
			[
				undefined,
				[
					{
						requests: 2,
						inputTokens: 4,
						outputTokens: 380,
						cacheReadTokens: 39857,
						cacheCreationTokens: 13702,
					},
				],
			],
			[
				FIXTURE_SUB_AGENT,
				[
					{
						requests: 2,
						inputTokens: 4,
						outputTokens: 340,
						cacheReadTokens: 15731,
						cacheCreationTokens: 16995,
					},
				],
			],
		],
	);
});

test("a run's usage in an answer is totalled by model and effort", async () => {
	const portal = await portalWithLead();
	await postFixtures(portal);

	const { body } = await portal.get("/projects/AP/sessions/1");

	const [total] = body.runs[0].usage;
	assert.equal(total.model, "claude-haiku-5-5");
	assert.equal(total.effort, "medium");
	assert.ok(Math.abs(total.costUsd - (0.0029341 + 0.00039527)) < 1e-12);
});

test("a sub-agent's run in an answer has its type and its times as text", async () => {
	const portal = await portalWithLead();
	await postFixtures(portal);

	const { body } = await portal.get("/projects/AP/sessions/1");

	const { usage: _usage, ...subAgentRun } = body.runs[1];
	assert.deepEqual(subAgentRun, {
		subAgentId: FIXTURE_SUB_AGENT,
		subAgentType: "Explore",
		startedAt: "2026-12-05T16:11:13.218Z",
		lastReportAt: "2026-12-05T16:11:16.285Z",
		lastToolRun: { tool: "Bash", madeAt: "2026-12-05T16:11:15.196Z" },
		finishedAt: "2026-12-05T16:11:16.296Z",
		workingMs: 3038,
	});
});

test("a session with no reports answers its main run with no usage", async () => {
	const portal = await portalWithLead();

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(body.runs, [
		{ startedAt: "2026-12-04T12:00:00Z", usage: [], workingMs: 0 },
	]);
});

test("a session's unassigned usage is only the usage that belongs to no work item", async () => {
	const portal = await portalWithUsageInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(body.unassigned.map(tokensOf), [
		{
			requests: 1,
			inputTokens: 10,
			outputTokens: 20,
			cacheReadTokens: 30,
			cacheCreationTokens: 40,
		},
	]);
});

test("a session whose usage all belongs to a work item has no unassigned usage", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await postFixtures(portal);

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(body.unassigned, []);
});

test("a work item's answer has the runs that worked on it, with only their usage on it", async () => {
	const portal = await portalWithUsageInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.runs.map((run: { session: number; usage: UsageTotal[] }) => [
			run.session,
			run.usage.map((total) => total.requests),
		]),
		[[1, [1]]],
	);
});

test("a work item that no run worked on answers an empty list of runs", async () => {
	const portal = await portalWithUsageInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/items/AP-2");

	assert.deepEqual(body.runs, []);
});

test("a report made before the handoff and arriving after it is usage of its session and its work item", async () => {
	const portal = await portalWithLead();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(6);
	await portal.postLogs(batchOf(apiRequest(noon.add({ minutes: 4 }))));

	const session = await portal.get("/projects/AP/sessions/1");
	const item = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		[
			session.body.session.state,
			session.body.runs[0].usage[0].requests,
			item.body.runs[0].usage[0].requests,
		],
		["ended", 1, 1],
	);
});
