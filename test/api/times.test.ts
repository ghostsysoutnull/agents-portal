import assert from "node:assert/strict";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	fixtureBatch,
} from "../telemetry/batches.ts";
import { noon, Portal, task } from "./portal.ts";

const MINUTE = 60_000;

// In the two fixture batches, the first report's work began at 16:11:10.797,
// the 2525 ms before the model request made at 16:11:13.322, and the last
// report was made at 16:11:17.177.
const FIXTURE_SPAN_MS = 6380;

// A portal with the project AP, its task AP-1, and its session 1, opened at
// noon by the Claude Code session of the fixture batches.
async function portalWithLead(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	return portal;
}

// A model request of the main agent, under way from one minute after noon to
// another.
function modelRequest(from: number, to: number) {
	return {
		...apiRequest(noon.add({ minutes: to })),
		duration_ms: { intValue: (to - from) * MINUTE },
	};
}

// Session 1 claims AP-1 at minute 5 and, at minute 9, reports a model request
// from minute 1 to 3, outside the claim, and one from minute 6 to 8, inside.
async function portalWithWorkInAndOutOfClaim(): Promise<Portal> {
	const portal = await portalWithLead();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(9);
	await portal.postLogs(batchOf(modelRequest(1, 3), modelRequest(6, 8)));
	return portal;
}

test("a work item's answer has its time, without elapsed time until it is done", async () => {
	const portal = await portalWithWorkInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(body.time, { workingMs: 2 * MINUTE, waitingMs: 2 * MINUTE });
});

test("a done work item's answer has its elapsed time", async () => {
	const portal = await portalWithWorkInAndOutOfClaim();
	portal.atMinute(10);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal(body.time.elapsedMs, 10 * MINUTE);
});

test("a session's answer has its working time, waiting and unassigned working time", async () => {
	const portal = await portalWithWorkInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(body.time, {
		workingMs: 4 * MINUTE,
		waitingMs: 2 * MINUTE,
		unassignedWorkingMs: 2 * MINUTE,
	});
});

test("a run in a session's answer has its working time", async () => {
	const portal = await portalWithWorkInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.equal(body.runs[0].workingMs, 4 * MINUTE);
});

test("a run in a work item's answer has only its working time inside the claim", async () => {
	const portal = await portalWithWorkInAndOutOfClaim();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal(body.runs[0].workingMs, 2 * MINUTE);
});

test("the fixture batches give working times of whole milliseconds, within the span of their reports", async () => {
	const portal = await portalWithLead();
	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));

	const { body } = await portal.get("/projects/AP/sessions/1");

	const workingTimes = [
		body.time.workingMs,
		...body.runs.map((run: { workingMs: number }) => run.workingMs),
	];
	for (const workingMs of workingTimes) {
		assert.ok(Number.isInteger(workingMs), `${workingMs} is not whole`);
		assert.ok(workingMs > 0 && workingMs <= FIXTURE_SPAN_MS, `${workingMs}`);
	}
});
