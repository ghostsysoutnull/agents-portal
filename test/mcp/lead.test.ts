import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;
const OPEN_ITEMS_SHOWN = 10;

test("a lead on a new project answers with the session's number and empty sections", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
		claudeCodeSessionId: "abc-123",
	});

	assert.equal(answer.isError, false);
	assert.equal(
		answer.text,
		[
			"Session 1.",
			"Last handoff: none",
			"Dead sessions: none",
			"Claims: none",
			"Started items: none",
			"Open items: none",
		].join("\n"),
	);
});

test("the briefing's sections come in the order of the session exchange", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 3 });

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});

	assert.equal(
		answer.text,
		[
			"Session 4.",
			"Last handoff: session 2, at 2026-12-04T12:00:00Z",
			"Done:",
			"  What was done.",
			"Left:",
			"  What is left.",
			"Learned:",
			"  What was learned.",
			"Dead sessions:",
			"- session 1, silent since 2026-12-04T12:00:00Z, held AP-1 task: The first task",
			"Claims:",
			"- AP-2 task: The second task, held by session 3",
			"Started items:",
			"- AP-1 task: The first task",
			"- AP-2 task: The second task",
			"Open items: none",
		].join("\n"),
	);
});

test("the briefing counts the open items it does not show", async () => {
	const portal = await portalWithTwoSessions();
	for (let count = 0; count < OPEN_ITEMS_SHOWN; count++) {
		await portal.post("/projects/AP/items", task(`Task ${count}`));
	}

	const answer = await new McpClient(portal).call("lead", {
		agent: "Claude Code",
	});

	assert.match(answer.text, /task: Task 7\n- and 2 more$/);
});
