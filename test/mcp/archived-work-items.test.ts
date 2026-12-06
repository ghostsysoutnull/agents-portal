import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

async function archive(portal: Portal, item: string): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/archive`, {});
}

test("look_up of an archived work item says archived in its first line, and names no holder", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await archive(portal, "AP-1");

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text.split("\n")[0],
		"AP-1 task, archived: The first task",
	);
});

test("look_up with a text and the status archived finds the archived work items alone", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-2");

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		text: "task",
		status: "archived",
	});

	assert.deepEqual(answer, {
		text: "Matches:\n- AP-2 task, archived: The second task",
		isError: false,
	});
});

test("look_up with a text and no status leaves the archived work items out", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-2");

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		text: "second",
	});

	assert.doesNotMatch(answer.text, /AP-2/);
});

test("a claim on an archived work item is refused with the line of the REST API", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		item: "AP-1",
	});

	assert.deepEqual(answer, {
		text: "Work item AP-1 is archived: restore it first.",
		isError: true,
	});
});

test("a handoff that marks an archived work item done is refused with the line of the REST API", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await archive(portal, "AP-1");

	const answer = await new McpClient(portal).call("handoff", {
		session: 1,
		done: "- Nothing.",
		left: "- Nothing.",
		learned: "- Nothing.",
		itemsDone: [{ item: "AP-1" }],
	});

	assert.equal(answer.isError, true);
	assert.equal(answer.text, "Work item AP-1 is archived: restore it first.");
});
