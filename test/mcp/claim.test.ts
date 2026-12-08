import assert from "node:assert/strict";
import { test } from "node:test";
import { portalWithTwoSessions } from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

test("a claim answers with the work item's detail and its notes", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "Begin here." });

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		item: "AP-1",
	});

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text,
		[
			"AP-1 task, started: The first task",
			"Description: none",
			"Notes:",
			"- API caller: Begin here.",
			"Session 1 has no name yet: pass sessionName with a claim, also with one on the work item you hold.",
		].join("\n"),
	);
});

test("a claim without an id creates the work item and claims it", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		kind: "feature",
		title: "Found on the way",
		description: "It came up.",
	});

	assert.match(answer.text, /^AP-3 feature, started: Found on the way\n/);
	const { body } = await portal.get("/projects/AP/briefing");
	assert.deepEqual(body.briefing.claims, [
		{ id: "AP-3", kind: "feature", title: "Found on the way", heldBy: 1 },
	]);
});

test("a claim without an id or a title is refused by the fields of a new work item", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("claim", { session: 1 });

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^The input does not fit at "kind"/);
});

test("a claim of a new work item whose title has a line break is refused, and creates nothing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		kind: "feature",
		title: "Two\nlines",
		description: "",
	});

	assert.equal(answer.isError, true);
	assert.match(
		answer.text,
		/^The input does not fit at "title": a title is one line/,
	);
	assert.equal((await portal.get("/projects/AP/items")).body.items.length, 2);
});

test("a claim on a held work item is refused, naming the session that holds it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await new McpClient(portal).call("claim", {
		session: 2,
		item: "AP-1",
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /^Work item AP-1 is held by session 1: /);
});

test("a claimed defect shows that no cause is recorded yet", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A defect",
		description: "It breaks.",
	});

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		item: "AP-3",
	});

	assert.match(answer.text, /\nCause: none recorded\nSession 1 has no name/);
});

test("a claim leaves the work item's findings out", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "human",
		countsAgainst: "main",
		text: "The brief is missing a rule.",
	});

	const answer = await new McpClient(portal).call("claim", {
		session: 1,
		item: "AP-1",
	});

	assert.doesNotMatch(answer.text, /Findings|brief/);
});
