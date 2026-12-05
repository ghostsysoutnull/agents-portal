import assert from "node:assert/strict";
import { test } from "node:test";
import { portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

test("a defect is filed without a claim and answered with its id", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("defect", {
		session: 1,
		title: "It breaks",
		description: "On every second call.",
	});

	assert.deepEqual(answer, { text: "Filed defect AP-3.", isError: false });
	const { body } = await portal.get("/projects/AP/items/AP-3");
	assert.equal(body.item.kind, "defect");
	assert.equal(body.item.status, "open");
	assert.deepEqual(body.history[0].actor, { kind: "session", session: 1 });
});

test("a defect whose title has a line break is refused, and is not filed", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("defect", {
		session: 1,
		title: "It breaks\non every second call",
		description: "",
	});

	assert.equal(answer.isError, true);
	assert.match(
		answer.text,
		/^The input does not fit at "title": a title is one line/,
	);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});
