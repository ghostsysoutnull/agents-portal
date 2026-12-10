import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

test("handing_off records the start of the handoff and says so", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("handing_off", {
		session: 2,
	});

	assert.deepEqual(answer, {
		text: "Session 2 has started its handoff.",
		isError: false,
	});
	const kinds = await eventKinds(portal, "AP");
	assert.equal(kinds.includes("handoff-started"), true);
});

test("a second handing_off answers the same line", async () => {
	const portal = await portalWithTwoSessions();
	const mcp = new McpClient(portal);
	await mcp.call("handing_off", { session: 1 });

	const answer = await mcp.call("handing_off", { session: 1 });

	assert.equal(answer.text, "Session 1 has started its handoff.");
});

test("a dead session that calls handing_off is told it came back first", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await new McpClient(portal).call("handing_off", {
		session: 1,
	});

	assert.equal(
		answer.text,
		"This session was taken for dead and is live again.\nSession 1 has started its handoff.",
	);
});

test("an ended session is refused and told to take the lead again", async () => {
	const portal = await portalWithTwoSessions();
	const mcp = new McpClient(portal);
	await mcp.call("handoff", { session: 1, done: "", left: "", learned: "" });

	const answer = await mcp.call("handing_off", { session: 1 });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /take the lead again/);
});
