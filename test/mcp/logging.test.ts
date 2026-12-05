import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

async function portalWithSessionsAndNoLines(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	portal.forgetLoggedLines();
	return portal;
}

test("a tool call that is done logs one line with its project, tool and session", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await new McpClient(portal).call("claim", { session: 2, item: "AP-1" });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 tool AP claim, session 2: done, 0 ms",
	]);
});

test("a lead's line names the session it opened", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await new McpClient(portal).call("lead", { agent: "Claude Code" });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 tool AP lead, session 3: done, 0 ms",
	]);
});

test("a refused tool call logs one line with refused and the refusal", async () => {
	const portal = await portalWithSessionsAndNoLines();
	const client = new McpClient(portal);
	await client.call("claim", { session: 1, item: "AP-1" });
	portal.forgetLoggedLines();

	await client.call("claim", { session: 2, item: "AP-1" });

	const [line, ...more] = portal.loggedLines();
	assert.match(
		line ?? "",
		/^12:00:00 tool AP claim, session 2: refused, 0 ms: [^\n]*AP-1[^\n]*$/,
	);
	assert.deepEqual(more, []);
});

test("a refused tool call that makes more than one REST call logs one line", async () => {
	const portal = await portalWithSessionsAndNoLines();

	await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 tool AP finish, session 1: refused, 0 ms: Session 1 holds no work item: claim one first.",
	]);
});

test("a refusal's line on a tool call leaves out the projects that exist", async () => {
	const portal = new Portal();

	await new McpClient(portal, "XX").call("lead", { agent: "Claude Code" });

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 tool XX lead: refused, 0 ms: There is no project with the key XX: create it first.",
	]);
});

test("a fault in a tool call logs failed with the error and where it came from", async () => {
	const database = new DatabaseSync(":memory:");
	const portal = new Portal(database);
	database.close();

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});

	assert.match(answer.text, /^The portal failed: [^\n]+$/);
	const [line, ...more] = portal.loggedLines();
	assert.match(
		line ?? "",
		/^12:00:00 tool AP lead: failed, 0 ms: Error: database is not open\n\s+at /,
	);
	assert.deepEqual(more, []);
});
