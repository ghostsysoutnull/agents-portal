import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";
import { McpClient } from "./mcp-client.ts";

const SILENCE_LIMIT_MINUTES = 30;

function call(portal: Portal, tool: string, args: object) {
	return new McpClient(portal).call(tool, args);
}

function lastLineOf(text: string): string | undefined {
	return text.split("\n").at(-1);
}

test("a claim with a name ends with the line that says the session's name", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "claim", {
		session: 1,
		item: "AP-1",
		sessionName: "session names",
	});

	assert.equal(answer.isError, false);
	assert.equal(lastLineOf(answer.text), 'Session 1 is named "session names".');
});

test("a claim without a name by a session with none ends with the line that says how to give one", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "claim", { session: 2, item: "AP-1" });

	assert.equal(
		lastLineOf(answer.text),
		"Session 2 has no name yet: pass sessionName with a claim, also with one on the work item you hold.",
	);
});

test("a claim without a name by a session named before ends with its name", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", { session: 1, item: "AP-1", sessionName: "a" });

	const answer = await call(portal, "claim", { session: 1, item: "AP-2" });

	assert.equal(lastLineOf(answer.text), 'Session 1 is named "a".');
});

test("a claim of the work item the session holds gives it a name", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", { session: 1, item: "AP-1" });

	const answer = await call(portal, "claim", {
		session: 1,
		item: "AP-1",
		sessionName: "session names",
	});

	assert.equal(lastLineOf(answer.text), 'Session 1 is named "session names".');
});

test("a claim of a new work item with a name creates it, claims it and names the session", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "claim", {
		session: 1,
		...task("Found on the way"),
		sessionName: "session names",
	});

	assert.match(answer.text, /^AP-3 task, started: Found on the way\n/);
	assert.equal(lastLineOf(answer.text), 'Session 1 is named "session names".');
});

test("a claim with a name that does not fit is refused in one line, and claims nothing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "claim", {
		session: 1,
		item: "AP-1",
		sessionName: 'the "tab" title',
	});

	assert.deepEqual(answer, {
		isError: true,
		text: "The session's name does not fit: it has a quotation mark. Fix it and claim again.",
	});
	const { body } = await portal.get("/projects/AP/briefing");
	assert.deepEqual(body.briefing.claims, []);
});

test("a claim with a name that is not a string is refused at the door", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await call(portal, "claim", {
		session: 1,
		item: "AP-1",
		sessionName: 5,
	});

	assert.equal(answer.isError, true);
	assert.match(answer.text, /sessionName/);
});

test("a claim on a work item another session holds names the holder with its name", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", {
		session: 2,
		item: "AP-1",
		sessionName: "telegram answers",
	});

	const answer = await call(portal, "claim", { session: 1, item: "AP-1" });

	assert.deepEqual(answer, {
		isError: true,
		text: 'Work item AP-1 is held by session 2 "telegram answers": claim another work item, or ask that session to finish or hand off.',
	});
});

test("look_up's first line names the holder with its name", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", {
		session: 2,
		item: "AP-1",
		sessionName: "commits shown",
	});

	const answer = await call(portal, "look_up", { session: 1, item: "AP-1" });

	assert.equal(
		answer.text.split("\n")[0],
		'AP-1 task, started, held by session 2 "commits shown": The first task',
	);
});

test("look_up's first line names a holder with no name by its number alone", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", { session: 2, item: "AP-1" });

	const answer = await call(portal, "look_up", { session: 1, item: "AP-1" });

	assert.equal(
		answer.text.split("\n")[0],
		"AP-1 task, started, held by session 2: The first task",
	);
});

test("the briefing names the last handoff's session, the dead session and the holder", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", {
		session: 1,
		item: "AP-2",
		sessionName: "feed groups",
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await call(portal, "claim", {
		session: 3,
		...task("Design docs"),
		sessionName: "design docs",
	});
	await portal.post("/projects/AP/sessions/3/handoff", handoffSections());
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await call(portal, "claim", {
		session: 2,
		item: "AP-1",
		sessionName: "telegram answers",
	});

	const answer = await call(portal, "lead", { agent: "Claude Code" });

	const lines = answer.text.split("\n");
	assert.equal(lines[0], "Session 4.");
	assert.equal(
		lines[1],
		'Last handoff: session 3 "design docs", at 2026-12-04T12:00:00Z',
	);
	assert.ok(
		lines.includes(
			'- session 1 "feed groups", silent since 2026-12-04T12:00:00Z, held AP-2 task: The second task',
		),
	);
	assert.ok(
		lines.includes(
			'- AP-1 task: The first task, held by session 2 "telegram answers"',
		),
	);
});

test("a retrospective's line names its holder by its number alone", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", { session: 1, item: "AP-1", sessionName: "a" });
	await call(portal, "retrospective", { session: 1, action: "start" });

	const answer = await call(portal, "retrospective", {
		session: 1,
		action: "read",
	});

	assert.match(
		answer.text,
		/\n- Retrospective 1, AP-3, by session 1: started, held by session 1\.\n/,
	);
});

test("a start of a retrospective another session holds names the holder with its name", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "claim", {
		session: 1,
		item: "AP-1",
		sessionName: "retrospective",
	});
	await call(portal, "retrospective", { session: 1, action: "start" });

	const answer = await call(portal, "retrospective", {
		session: 2,
		action: "start",
	});

	assert.deepEqual(answer, {
		isError: true,
		text: 'Work item AP-3 is held by session 1 "retrospective": claim another work item, or ask that session to finish or hand off.',
	});
});

test("a start of a retrospective another session holds names a holder with no name by its number alone", async () => {
	const portal = await portalWithTwoSessions();
	await call(portal, "retrospective", { session: 1, action: "start" });

	const answer = await call(portal, "retrospective", {
		session: 2,
		action: "start",
	});

	assert.equal(
		answer.text,
		"Work item AP-3 is held by session 1: claim another work item, or ask that session to finish or hand off.",
	);
});

test("claim's field sessionName says to name the session again each time its work moves to another activity", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await new McpClient(portal).send({ method: "tools/list" });

	const tool = body.result.tools.find(
		(listed: { name: string }) => listed.name === "claim",
	);
	assert.equal(
		tool.inputSchema.properties.sessionName.description,
		"A name for your session, two or three words that say what it works on, given with your first claim and again each time its work moves to another activity, with your next claim or with a claim of the work item you hold.",
	);
});
