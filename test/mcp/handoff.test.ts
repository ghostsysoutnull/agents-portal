import assert from "node:assert/strict";
import { test } from "node:test";
import { portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const sections = {
	done: "What was done.",
	left: "What is left.",
	learned: "What was learned.",
};

test("a handoff marks its work items done, leaves its notes and ends the session", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await new McpClient(portal).call("handoff", {
		session: 1,
		...sections,
		itemsDone: [{ item: "AP-1" }],
		itemsLeft: [{ item: "AP-2", text: "Not begun." }],
	});

	assert.deepEqual(answer, {
		text: "Session 1 has handed off and ended.",
		isError: false,
	});
	const done = await portal.get("/projects/AP/items/AP-1");
	assert.equal(done.body.item.status, "done");
	const left = await portal.get("/projects/AP/items/AP-2");
	assert.equal(left.body.notes[0].text, "Not begun.");
});

test("a handoff needs no lists when it marks nothing done and leaves no notes", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("handoff", {
		session: 1,
		...sections,
	});

	assert.equal(answer.isError, false);
});

test("a handoff with a section that is too long is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("handoff", {
		session: 1,
		...sections,
		learned: "x".repeat(1001),
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /"learned"/);
});
