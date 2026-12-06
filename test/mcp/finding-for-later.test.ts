import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

// AP-1 held by session 1, and AP-2 open.
async function portalWithItemHeld(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

function remark(more: object = {}) {
	return {
		session: 1,
		foundBy: "reviewer",
		forLater: "AP-2",
		text: "The Slice page will need the epic's title.",
		...more,
	};
}

test("finding records a remark for later and answers where it is noted", async () => {
	const portal = await portalWithItemHeld();

	const answer = await new McpClient(portal).call("finding", remark());

	assert.deepEqual(answer, {
		text: "Recorded finding 1 on AP-1: for later, noted on AP-2.",
		isError: false,
	});
});

test("finding has the field forLater and tells of it in its description", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "finding",
	);
	assert.deepEqual(
		[tool.description, tool.inputSchema.properties.forLater.description],
		[
			"Record a finding on the work item you hold: a fault, or with rejected, a report checked and found not real, or with forLater, a true remark about later work.",
			"For a remark that is true and about later work: the id of the work item it concerns, which gets it as a note",
		],
	);
});

test("look_up tells a finding for later with the work item it concerns", async () => {
	const portal = await portalWithItemHeld();
	await new McpClient(portal).call("finding", remark());

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.match(
		answer.text,
		/^- 1 for later, found by reviewer, for AP-2: The Slice page will need the epic's title\.$/m,
	);
});

test("finding for later with no work item held is refused and told to claim first", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("finding", remark());

	assert.deepEqual(answer, {
		text: "Session 1 holds no work item: claim one first.",
		isError: true,
	});
});
