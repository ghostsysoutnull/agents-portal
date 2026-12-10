import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
	fixtureBatch,
} from "../telemetry/batches.ts";
import {
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const OTHER_SESSION_ID = "55332211-1111-4111-8111-111111111111";

// A portal with the project AP and its session 1, opened by the Claude Code
// session of the fixture batches, with the lines of its setup forgotten.
async function portalWithLead(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.forgetLoggedLines();
	return portal;
}

async function portalWithSessionsAndNoLines(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	portal.forgetLoggedLines();
	return portal;
}

// A batch of one tool run, made by the Claude Code session given.
function toolRunOf(claudeCodeSessionId: string): object {
	return batchOf({
		"session.id": { stringValue: claudeCodeSessionId },
		"event.name": { stringValue: "tool_result" },
		"event.timestamp": { stringValue: "2026-12-04T12:00:00Z" },
		tool_name: { stringValue: "Bash" },
		duration_ms: { stringValue: "60" },
		tool_input_size_bytes: { stringValue: "64" },
		tool_result_size_bytes: { stringValue: "11" },
	});
}

test("a write that names no session logs its method, address, status and time", async () => {
	const portal = new Portal();

	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 POST /api/projects 200, 0 ms",
	]);
});

test("a write that names a session in its body logs the session", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 POST /api/projects/AP/items/AP-1/claim 200 session 2, 0 ms",
	]);
});

test("a handoff logs the session its address names", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 POST /api/projects/AP/sessions/1/handoff 200 session 1, 0 ms",
	]);
});

test("a read that is answered logs nothing", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await portal.get("/projects/AP/items?session=1");

	assert.deepEqual(portal.loggedLines(), []);
});

test("a page that is answered logs nothing", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await portal.getPage("/projects/AP/activity");

	assert.deepEqual(portal.loggedLines(), []);
});

test("a refused read logs its method, address, status and refusal", async () => {
	const portal = new Portal();

	await portal.get("/projects/XX");

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 GET /api/projects/XX 404 There is no project with the key XX: create it first.",
	]);
});

test("a refused write logs its refusal and not a write", async () => {
	const portal = await portalWithSessionsAndNoLines();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.forgetLoggedLines();

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 2,
	});

	assert.deepEqual(portal.loggedLines(), [
		`12:00:00 POST /api/projects/AP/items/AP-1/claim 409 ${answer.body.refusal}`,
	]);
});

test("a refusal at the door of the MCP tools is logged", async () => {
	const portal = new Portal();

	await portal.request("http://127.0.0.1:4270/mcp/AP", {
		method: "POST",
		headers: { "content-type": "text/plain" },
		body: "{}",
	});

	const [line] = portal.loggedLines();
	assert.match(line ?? "", /^12:00:00 POST \/mcp\/AP 415 \S/);
});

test("a fault logs the call, 500 and the error with where it came from", async () => {
	const database = new DatabaseSync(":memory:");
	const portal = new Portal(database);
	database.close();

	await assert.rejects(
		portal.post("/projects", { key: "AP", name: "Agents Portal" }),
		/database is not open/,
	);

	const [line, ...more] = portal.loggedLines();
	assert.match(
		line ?? "",
		/^12:00:00 POST \/api\/projects 500 Error: database is not open\n\s+at /,
	);
	assert.deepEqual(more, []);
});

test("the two batches of a led session each log how many reports were recorded and dropped", async () => {
	const portal = await portalWithLead();

	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 reports AP session 1: 3 recorded, 0 dropped",
		"12:00:00 reports AP session 1: 6 recorded, 0 dropped",
	]);
});

test("reports with no session are logged once for their Claude Code session id", async () => {
	const portal = await portalWithLead();

	await portal.postLogs(toolRunOf(OTHER_SESSION_ID));
	await portal.postLogs(toolRunOf(OTHER_SESSION_ID));

	assert.deepEqual(portal.loggedLines(), [
		`12:00:00 reports dropped: Claude Code session ${OTHER_SESSION_ID} has no session here that is not ended`,
	]);
});

test("a batch after the handoff logs the report made before it as recorded and the one made after it as with no session", async () => {
	const portal = await portalWithLead();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(7);
	portal.forgetLoggedLines();

	await portal.postLogs(
		batchOf(
			apiRequest(noon.add({ minutes: 4 })),
			apiRequest(noon.add({ minutes: 6 })),
		),
	);

	assert.deepEqual(portal.loggedLines(), [
		"12:07:00 reports AP session 1: 1 recorded, 0 dropped",
		`12:07:00 reports dropped: Claude Code session ${FIXTURE_SESSION_ID} has no session here that is not ended`,
	]);
});

test("a batch with none of the three kinds of report logs nothing", async () => {
	const portal = await portalWithLead();

	await portal.postLogs(
		batchOf({
			"session.id": { stringValue: FIXTURE_SESSION_ID },
			"event.name": { stringValue: "user_prompt" },
		}),
	);

	assert.deepEqual(portal.loggedLines(), []);
});
