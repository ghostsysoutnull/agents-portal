import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

// AP-1 held by session 1.
async function portalWithItemHeld(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

function fault(more: object = {}) {
	return {
		session: 1,
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
		...more,
	};
}

test("finding records a fault on the work item the session holds, and answers one line", async () => {
	const portal = await portalWithItemHeld();

	const answer = await new McpClient(portal).call("finding", fault());

	assert.deepEqual(answer, {
		text: "Recorded finding 1 on AP-1: fault.",
		isError: false,
	});
});

test("finding records a rejected finding as rejected", async () => {
	const portal = await portalWithItemHeld();
	await new McpClient(portal).call("finding", fault());

	const answer = await new McpClient(portal).call("finding", {
		session: 1,
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
	});

	assert.equal(answer.text, "Recorded finding 2 on AP-1: rejected.");
});

test("finding is recorded as the session, with every field it was given", async () => {
	const portal = await portalWithItemHeld();

	await new McpClient(portal).call(
		"finding",
		fault({ foundByRun: "a1b2c3", countsAgainstRun: "d4e5f6" }),
	);

	const { body } = await portal.get("/projects/AP/items/AP-1");
	const { at: _at, ...finding } = body.findings[0];
	assert.deepEqual(finding, {
		number: 1,
		actor: { kind: "session", session: 1 },
		foundBy: "reviewer",
		countsAgainst: "developer",
		foundByRun: "a1b2c3",
		countsAgainstRun: "d4e5f6",
		text: "A held claim is not refused.",
	});
});

test("finding with no work item held is refused and told to claim first", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("finding", fault());

	assert.deepEqual(answer, {
		text: "Session 1 holds no work item: claim one first.",
		isError: true,
	});
});

test("finding that does not fit is refused with the record's line", async () => {
	const portal = await portalWithItemHeld();

	const answer = await new McpClient(portal).call(
		"finding",
		fault({ foundBy: "main", foundByRun: "a1b2c3" }),
	);

	assert.equal(answer.isError, true);
	assert.match(answer.text, /"foundByRun"/);
});

test("finding's call is measured for its session", async () => {
	const portal = await portalWithItemHeld();

	await new McpClient(portal).call("finding", fault());

	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.overhead.calls, 1);
});

test("finding's description tells of rejected", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "finding",
	);
	assert.match(tool.description, /rejected/);
});
