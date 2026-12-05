import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

// AP-1 held by session 1 since noon, and session 1 silent since.
async function portalWithSession1Dead(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	return portal;
}

test("a whole session goes through the tools: lead, claim, finish, handoff", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", {
		kind: "task",
		title: "The task",
		description: "",
	});
	const mcp = new McpClient(portal);

	const lead = await mcp.call("lead", { agent: "Claude Code" });
	const claim = await mcp.call("claim", { session: 1, item: "AP-1" });
	const finish = await mcp.call("finish", { session: 1 });
	const handoff = await mcp.call("handoff", {
		session: 1,
		done: "AP-1.",
		left: "Nothing.",
		learned: "Nothing.",
	});

	assert.match(lead.text, /^Session 1\.\n/);
	assert.match(lead.text, /Open items:\n- AP-1 task: The task$/);
	assert.match(claim.text, /^AP-1 task, started: The task/);
	assert.equal(finish.text, "AP-1 is done.");
	assert.equal(handoff.text, "Session 1 has handed off and ended.");
	const { body } = await portal.get("/projects/AP/sessions/1");
	assert.equal(body.session.state, "ended");
});

test("a read by a tool is a sign of life of its session", async () => {
	const portal = await portalWithTwoSessions();

	await new McpClient(portal).call("look_up", { session: 1, item: "AP-1" });

	assert.deepEqual((await eventKinds(portal, "AP")).slice(-2), [
		"session-seen",
		"tool-call-measured",
	]);
});

test("a dead session that calls finish gets its claim back first, and is told so", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(answer, {
		text: "This session was taken for dead and is live again. Before this call it got its claim on AP-1 back.\nAP-1 is done.",
		isError: false,
	});
});

test("a dead session whose work item was taken is told so on its refusal", async () => {
	const portal = await portalWithSession1Dead();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(answer, {
		text: "This session was taken for dead and is live again. Another session took AP-1 meanwhile, so it no longer holds it.\nSession 1 holds no work item: claim one first.",
		isError: true,
	});
});

test("a dead session that claims another work item is told what it got back before what it holds now", async () => {
	const portal = await portalWithSession1Dead();

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		item: "AP-2",
	});

	assert.match(
		answer.text,
		/^This session was taken for dead and is live again\. Before this call it got its claim on AP-1 back\.\nAP-2 task, started: /,
	);
});

test("a dead session that held nothing is told only that it came back", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await new McpClient(portal).call("look_up", {
		session: 2,
		item: "AP-1",
	});

	assert.match(
		answer.text,
		/^This session was taken for dead and is live again\.\nAP-1 task/,
	);
});

test("an ended session is refused by every tool and told to take the lead again", async () => {
	const portal = await portalWithTwoSessions();
	const mcp = new McpClient(portal);
	await mcp.call("handoff", {
		session: 1,
		done: "",
		left: "",
		learned: "",
	});

	const answer = await mcp.call("look_up", { session: 1, item: "AP-1" });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /take the lead again/);
});
