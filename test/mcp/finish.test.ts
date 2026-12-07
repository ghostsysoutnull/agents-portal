import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

// AP-3 is a defect that session 1 holds.
async function portalWithDefectHeld(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
		session: 1,
		claim: true,
	});
	return portal;
}

test("finish marks the work item the session holds done", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(answer, { text: "AP-1 is done.", isError: false });
});

test("finish leaves its closing note on the work item", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	await new McpClient(portal).call("finish", {
		session: 1,
		closingNote: "All of it.",
	});

	const { body } = await portal.get("/projects/AP/items/AP-1");
	assert.deepEqual(
		body.notes.map((note: { text: string }) => note.text),
		["All of it."],
	);
});

test("finish with no work item held is refused and told to claim first", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.deepEqual(answer, {
		text: "Session 1 holds no work item: claim one first.",
		isError: true,
	});
});

test("finish of a defect with its cause names the cause", async () => {
	const portal = await portalWithDefectHeld();

	const answer = await new McpClient(portal).call("finish", {
		session: 1,
		cause: "AP-1",
	});

	assert.deepEqual(answer, {
		text: "AP-3 is done; its cause is AP-1.\nA retrospective is due: 1 defect got its cause since the project began. Run /retrospective before your next work item.",
		isError: false,
	});
});

test("finish of a defect whose cause is unknown says so", async () => {
	const portal = await portalWithDefectHeld();

	const answer = await new McpClient(portal).call("finish", {
		session: 1,
		cause: "unknown",
	});

	assert.equal(answer.text, "AP-3 is done; its cause is unknown.");
});

test("finish of a defect without its cause is refused", async () => {
	const portal = await portalWithDefectHeld();

	const answer = await new McpClient(portal).call("finish", { session: 1 });

	assert.equal(answer.isError, true);
	const { body } = await portal.get("/projects/AP/items/AP-3");
	assert.equal(body.item.status, "started");
});
