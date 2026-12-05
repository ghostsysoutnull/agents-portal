import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const initialize = {
	method: "initialize",
	params: {
		protocolVersion: "2025-06-18",
		capabilities: {},
		clientInfo: { name: "a test", version: "1" },
	},
};

test("the project's address answers initialize with the portal's tools", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).send(initialize);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.result.serverInfo.name, "agents-portal");
	assert.ok("tools" in answer.body.result.capabilities);
});

test("the six tools of slice 1 and the finding tool are listed", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).send({ method: "tools/list" });

	assert.deepEqual(
		answer.body.result.tools.map((tool: { name: string }) => tool.name),
		["lead", "claim", "finish", "defect", "finding", "look_up", "handoff"],
	);
});

test("a tool is called without initialize first, since nothing is kept between requests", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.equal(answer.isError, false);
	assert.match(answer.text, /^AP-1 task, open: The first task/);
});

test("a tool called at an unknown project is refused with the keys of the projects that exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal, "APP").call("lead", {
		agent: "Claude Code",
	});

	assert.equal(answer.isError, true);
	assert.equal(
		answer.text,
		"There is no project with the key APP: create it first.\nProjects that exist: AP, XY.",
	);
});

test("an unknown project with no projects at all says none exist", async () => {
	const portal = new Portal();

	const answer = await new McpClient(portal, "AP").call("lead", {
		agent: "Claude Code",
	});

	assert.match(answer.text, /Projects that exist: none\.$/);
});

test("a tool's input that does not fit is answered as an error", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("look_up", { item: "AP-1" });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /session/);
});

test("a fault of the portal is answered as an error in one line", async () => {
	const database = new DatabaseSync(":memory:");
	const portal = new Portal(database);
	database.close();

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The portal failed: [^\n]+$/);
});

test("a request to the MCP address on a host that is not the portal's own is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.request("http://evil.example:4270/mcp/AP", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
	});

	assert.equal(answer.status, 403);
});

test("a request to the MCP address that is not JSON is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.request("http://127.0.0.1:4270/mcp/AP", {
		method: "POST",
		headers: { "content-type": "text/plain" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
	});

	assert.equal(answer.status, 415);
});

test("a GET to the MCP address is refused, since there is no stream to open", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.request("http://127.0.0.1:4270/mcp/AP");

	assert.equal(answer.status, 405);
	assert.match(answer.body.refusal, /only POST/);
});
