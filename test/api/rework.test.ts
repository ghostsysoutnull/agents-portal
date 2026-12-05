import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import { noon, Portal, task } from "./portal.ts";

const MINUTE = 60_000;
const FINDING = "/projects/AP/items/AP-1/finding";
const DEVELOPER_RUN = "dev-1";

// A portal with the project AP, its task AP-1, and its session 1, opened at
// noon by the Claude Code session of the fixture batches, that holds AP-1
// from noon.
async function portalWithTaskHeld(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

// A model request of the main agent on Haiku, under way from one minute after
// noon to another.
function mainRequest(from: number, to: number) {
	return {
		...apiRequest(noon.add({ minutes: to })),
		duration_ms: { intValue: (to - from) * MINUTE },
	};
}

// The same, made by the developer's run on Sonnet.
function developerRequest(from: number, to: number) {
	return {
		...mainRequest(from, to),
		agent_id: { stringValue: DEVELOPER_RUN },
		model: { stringValue: "claude-sonnet-5-5" },
	};
}

// A fault in the developer's work, recorded by an API caller.
function fault(more: object = {}) {
	return {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
		...more,
	};
}

// The developer worked from minute 1 to 3, a fault was recorded at minute 5,
// and the developer worked again from minute 6 to 8.
async function portalWithRework(): Promise<Portal> {
	const portal = await portalWithTaskHeld();
	portal.atMinute(5);
	await portal.post(FINDING, fault());
	portal.atMinute(9);
	await portal.postLogs(
		batchOf(developerRequest(1, 3), developerRequest(6, 8)),
	);
	return portal;
}

test("a work item's answer has its rework", async () => {
	const portal = await portalWithRework();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(body.rework, {
		usage: [
			{
				model: "claude-sonnet-5-5",
				effort: "medium",
				requests: 1,
				inputTokens: 10,
				outputTokens: 20,
				cacheReadTokens: 30,
				cacheCreationTokens: 40,
				costUsd: 0.25,
			},
		],
		workingMs: 2 * MINUTE,
	});
});

test("a work item with no rework answers an empty usage and no working time", async () => {
	const portal = await portalWithTaskHeld();
	portal.atMinute(9);
	await portal.postLogs(
		batchOf(developerRequest(1, 3), developerRequest(6, 8)),
	);

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(body.rework, { usage: [], workingMs: 0 });
});

test("a finding on a work item's answer has the model of a side that names a run", async () => {
	const portal = await portalWithTaskHeld();
	portal.atMinute(5);
	await portal.post(FINDING, fault({ countsAgainstRun: DEVELOPER_RUN }));
	portal.atMinute(9);
	await portal.postLogs(batchOf(developerRequest(1, 3)));

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(body.findings[0], {
		number: 1,
		at: "2026-12-04T12:05:00Z",
		actor: { kind: "api" },
		foundBy: "reviewer",
		countsAgainst: "developer",
		countsAgainstRun: DEVELOPER_RUN,
		text: "A held claim is not refused.",
		countsAgainstModel: "claude-sonnet-5-5",
		countsAgainstEffort: "medium",
	});
});

test("a finding on a work item's answer marks a mixed side", async () => {
	const portal = await portalWithTaskHeld();
	portal.atMinute(5);
	await portal.post(FINDING, fault({ countsAgainst: "main" }));
	portal.atMinute(9);
	await portal.postLogs(
		batchOf(mainRequest(1, 2), {
			...mainRequest(2, 4),
			model: { stringValue: "claude-opus-5-5" },
			output_tokens: { intValue: 9000 },
		}),
	);

	const { body } = await portal.get("/projects/AP/items/AP-1");

	const { countsAgainstModel, countsAgainstEffort, countsAgainstMixed } =
		body.findings[0];
	assert.deepEqual(
		[countsAgainstModel, countsAgainstEffort, countsAgainstMixed],
		["claude-opus-5-5", "medium", true],
	);
});

test("a side of a finding with no model has none of its model fields", async () => {
	const portal = await portalWithTaskHeld();
	portal.atMinute(5);
	await portal.post(FINDING, fault({ foundBy: "human" }));
	portal.atMinute(9);
	await portal.postLogs(batchOf(mainRequest(1, 3)));

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(modelFieldsOf(body.findings[0]), []);
});

test("the answers of the three finding writes leave the models out", async () => {
	const portal = await portalWithTaskHeld();
	portal.atMinute(5);
	await portal.post(FINDING, fault({ countsAgainstRun: DEVELOPER_RUN }));
	portal.atMinute(9);
	await portal.postLogs(batchOf(developerRequest(1, 3)));

	const recorded = await portal.post(FINDING, fault({ foundBy: "main" }));
	const rejected = await portal.post(
		"/projects/AP/items/AP-1/findings/2/reject",
		{},
	);
	const withdrawn = await portal.post(
		"/projects/AP/items/AP-1/findings/2/withdraw",
		{},
	);

	const answers = [recorded, rejected, withdrawn].map(({ body }) => [
		...body.findings,
		...(body.finding === undefined ? [] : [body.finding]),
	]);
	assert.deepEqual(answers.flat().flatMap(modelFieldsOf), []);
});

const MODEL_FIELD = /(Model|Effort|Mixed)$/;

function modelFieldsOf(finding: object): string[] {
	return Object.keys(finding).filter((key) => MODEL_FIELD.test(key));
}
