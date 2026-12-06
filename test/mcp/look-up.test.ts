import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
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
			"Findings: none",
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
			"Findings: none",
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

test("look_up lists the findings after the notes, one line each", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
	});
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "tester",
		rejected: true,
		text: "Not real.",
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
			"Findings:",
			"- 1 fault, found by reviewer, counts against developer: A held claim is not refused.",
			"- 2 rejected, found by tester: Not real.",
			"Defects caused: none",
		].join("\n"),
	);
});

test("look_up does not tell a work item's commits", async () => {
	const portal = await portalWithTwoSessions();
	const client = new McpClient(portal);
	const lookUp = { session: 1, item: "AP-1" };
	const before = await client.call("look_up", lookUp);
	const commit = "c1".padStart(40, "0");
	await portal.post("/projects/AP/repository", {
		commits: [
			{
				id: commit,
				parents: [],
				message: "AP-1: a change",
				author: "Ada Lovelace",
				at: "2026-12-04T12:00:00Z",
			},
		],
		branches: [{ name: "main", tip: commit }],
	});

	const after = await client.call("look_up", lookUp);

	assert.equal(after.text, before.text);
});

const SILENCE_LIMIT_MINUTES = 30;

// The first line of a work item's detail, as the session asks for it.
async function firstLineOf(
	portal: Portal,
	lookUp: { session: number; item: string },
): Promise<string> {
	const answer = await new McpClient(portal).call("look_up", lookUp);
	return answer.text.split("\n")[0] ?? "";
}

async function claim(portal: Portal, item: string, session: number) {
	await portal.post(`/projects/AP/items/${item}/claim`, { session });
}

test("look_up names the session that holds a work item", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 2);

	const line = await firstLineOf(portal, { session: 1, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, held by session 2: The first task");
});

test("look_up names the session that asks when it holds the work item", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);

	const line = await firstLineOf(portal, { session: 1, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, held by session 1: The first task");
});

test("look_up says a started work item is not held once its holder claims another", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await claim(portal, "AP-2", 1);

	const line = await firstLineOf(portal, { session: 2, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, not held: The first task");
});

test("look_up says a started work item is not held once its holder hands off", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const line = await firstLineOf(portal, { session: 2, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, not held: The first task");
});

test("look_up names the session that holds a work item now, not the one before", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await claim(portal, "AP-2", 1);
	await claim(portal, "AP-1", 2);

	const line = await firstLineOf(portal, { session: 1, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, held by session 2: The first task");
});

test("look_up says a work item of a dead session is not held", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES / 2);
	await portal.get("/projects/AP/items/AP-2?session=2");
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const line = await firstLineOf(portal, { session: 2, item: "AP-1" });

	assert.equal(line, "AP-1 task, started, not held: The first task");
});

test("look_up by a dead session gives its work item back and names it as the holder", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.deepEqual(answer.text.split("\n").slice(0, 2), [
		"This session was taken for dead and is live again. Before this call it got its claim on AP-1 back.",
		"AP-1 task, started, held by session 1: The first task",
	]);
});

test("look_up by a dead session names the session that took its work item", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await claim(portal, "AP-1", 2);

	const answer = await new McpClient(portal).call("look_up", {
		session: 1,
		item: "AP-1",
	});

	assert.equal(
		answer.text.split("\n")[1],
		"AP-1 task, started, held by session 2: The first task",
	);
});

test("look_up names the session that created a work item and claimed it in one call", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("A third task"),
		session: 1,
		claim: true,
	});

	const line = await firstLineOf(portal, { session: 2, item: "AP-3" });

	assert.equal(line, "AP-3 task, started, held by session 1: A third task");
});

test("look_up of a done work item says only that it is done", async () => {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", 1);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const line = await firstLineOf(portal, { session: 2, item: "AP-1" });

	assert.equal(line, "AP-1 task, done: The first task");
});
