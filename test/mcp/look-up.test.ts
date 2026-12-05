import assert from "node:assert/strict";
import { test } from "node:test";
import { portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

test("look_up answers with a work item's detail and the defects it caused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
	});

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.equal(
		answer.text,
		[
			"AP-1 task, open: The first task",
			"Description: none",
			"Notes: none",
			"Defects caused:",
			"- AP-3 defect: A defect",
		].join("\n"),
	);
});

test("look_up of a defect names its cause", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		cause: "AP-1",
		closingNote: "Fixed.",
	});

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-3",
	});

	assert.equal(
		answer.text,
		[
			"AP-3 defect, done: A defect",
			"Description: none",
			"Notes:",
			"- session 1: Fixed.",
			"Cause: AP-1 task: The first task",
			"Defects caused: none",
		].join("\n"),
	);
});

test("look_up of a work item of another project is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "XY-1",
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /XY-1/);
});
