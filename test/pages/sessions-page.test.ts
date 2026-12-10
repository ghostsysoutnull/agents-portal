import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionAnswer } from "../../src/pages/project-answer.ts";
import type { ListedSession } from "../../src/pages/sessions-answer.ts";
import { SessionsView } from "../../src/pages/sessions-view.ts";
import {
	handoffSections,
	noon,
	Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";
import { bodyRowsOf } from "./table-rows.ts";

const MORE_THAN_TWENTY = 25;
const A_THOUSAND = 1000;

async function sessionsPage(portal: Portal): Promise<string> {
	return (await portal.getPage("/projects/AP/sessions")).text;
}

// The panel by the heading in its bar, up to the panel's end.
function panelOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
	assert.notEqual(start, -1, `the page has the panel ${heading}`);
	return page.slice(start, page.indexOf("</section>", start));
}

// The rows of a table's body, each as its markup.
function rowMarkupsOf(markup: string): string[] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(markup);
	return (body?.[1] ?? "").split("\n").filter((row) => row.trim() !== "");
}

// A portal with the project AP and so many sessions, all opened at noon.
async function portalWithSessions(count: number): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	for (let session = 1; session <= count; session++) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
	return portal;
}

// Session 1 of AP, led by the Claude Code session of the batches, with two
// model requests reported at minute 3, and session 2, which reported none.
async function portalWithReports(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	portal.atMinute(3);
	await portal.postLogs(
		batchOf(
			apiRequest(noon.add({ minutes: 1 })),
			apiRequest(noon.add({ minutes: 2 })),
		),
	);
	return portal;
}

test("the Sessions page is an HTML page with the project's key and Sessions as its title", async () => {
	const portal = await portalWithTwoSessions();

	const { status, contentType, text } = await portal.getPage(
		"/projects/AP/sessions",
	);

	assert.equal(status, 200);
	assert.match(contentType, /^text\/html/);
	assert.match(text, /<title>AP Sessions<\/title>/);
});

test("the head has the row of links, the project linked to its page, its key and Sessions, and when the page was loaded", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const page = await sessionsPage(portal);

	assert.match(
		page,
		/<header class="page-head">\n<nav class="pages"[^\n]*<\/nav>\n<h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span> Sessions<\/h1>\n<div class="status"><div class="freshness asof" title="This page does not update itself. Reload to see it as it is now."><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span>/,
	);
});

test("the page does not update itself", async () => {
	const portal = await portalWithTwoSessions();

	const page = await sessionsPage(portal);

	assert.doesNotMatch(page, /<script/);
});

test("the panel Sessions counts the sessions beside its heading", async () => {
	const portal = await portalWithTwoSessions();

	const page = await sessionsPage(portal);

	assert.match(
		page,
		/<section class="panel"><h2>Sessions <span class="count">2<\/span><\/h2>/,
	);
});

test("a project with no session has the count 0 and says so", async () => {
	const portal = await portalWithSessions(0);

	const panel = panelOf(await sessionsPage(portal), "Sessions");

	assert.match(
		panel,
		/^<h2>Sessions <span class="count">0<\/span><\/h2><div class="panel-body">\n<p class="muted">No sessions yet\.<\/p>/,
	);
	assert.doesNotMatch(panel, /<table>/);
});

test("a project with one session has it as the one row", async () => {
	const portal = await portalWithSessions(1);

	const rows = bodyRowsOf(panelOf(await sessionsPage(portal), "Sessions"));

	assert.deepEqual(rows, [["1", "Claude Code", "12:00:00", "live", "no data"]]);
});

test("the table has the columns of Recent sessions", async () => {
	const portal = await portalWithTwoSessions();

	const panel = panelOf(await sessionsPage(portal), "Sessions");

	assert.match(
		panel,
		/<thead><tr><th>Session<\/th><th>Agent<\/th><th>Started<\/th><th>How it ended<\/th><th class="number">Tokens<\/th><th class="number">Money \(estimate\)<\/th><th class="number">Working time<\/th><\/tr><\/thead>/,
	);
});

test("every session is there, newest first, more than twenty too", async () => {
	const portal = await portalWithSessions(MORE_THAN_TWENTY);

	const panel = panelOf(await sessionsPage(portal), "Sessions");

	const numbers = bodyRowsOf(panel).map(([session]) => Number(session));
	assert.match(panel, /<span class="count">25<\/span>/);
	assert.deepEqual(
		numbers,
		Array.from({ length: MORE_THAN_TWENTY }, (_, index) => 25 - index),
	);
});

test("a session links to its page", async () => {
	const portal = await portalWithSessions(1);

	const page = await sessionsPage(portal);

	assert.match(
		page,
		/<tr><td><a href="\/projects\/AP\/sessions\/1">1<\/a><\/td>/,
	);
});

test("a live session, one that handed off and one found dead read as on Recent sessions", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	portal.atMinute(40);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const rows = bodyRowsOf(panelOf(await sessionsPage(portal), "Sessions"));

	assert.deepEqual(
		rows.map(([session, , , ended]) => [session, ended]),
		[
			["3", "live"],
			["2", "found dead last seen at 12:00:00"],
			["1", "handed off at 12:05:00"],
		],
	);
});

test("a session that reported has its tokens, money and working time, and one none of whose runs reported reads no data", async () => {
	const portal = await portalWithReports();

	const rows = bodyRowsOf(panelOf(await sessionsPage(portal), "Sessions"));

	assert.deepEqual(rows, [
		["2", "Claude Code", "12:00:00", "live", "no data"],
		["1", "Claude Code", "12:00:00", "live", "200", "$0.50", "2 s"],
	]);
});

test("a session reads the same on the Sessions page as in Recent sessions", async () => {
	const portal = await portalWithReports();
	const project = (await portal.getPage("/projects/AP")).text;

	const page = await sessionsPage(portal);

	assert.deepEqual(
		rowMarkupsOf(panelOf(page, "Sessions")),
		rowMarkupsOf(panelOf(project, "Recent sessions")),
	);
});

test("the Sessions page of a project that does not exist says so, with 404", async () => {
	const portal = await portalWithTwoSessions();

	const { status, text } = await portal.getPage("/projects/ZZ/sessions");

	assert.equal(status, 404);
	assert.match(text, /<h1>No such project<\/h1>/);
	assert.match(text, /There is no project with the key ZZ/);
});

test("the page of one session is still at its own address", async () => {
	const portal = await portalWithTwoSessions();

	const { status, text } = await portal.getPage("/projects/AP/sessions/2");

	assert.equal(status, 200);
	assert.match(text, /<title>[^<]*Session 2[^<]*<\/title>/);
});

test("a count of a thousand sessions or more is written with its thousands separated", () => {
	const view = new SessionsView(
		{
			asOf: "2026-12-04T12:00:00Z",
			project: { key: "AP", name: "Agents Portal" },
			sessions: Array.from({ length: A_THOUSAND }, (_, index) =>
				unreportedSession(index + 1),
			),
		},
		"UTC",
	);

	const page = view.render().toString();

	assert.match(page, /<h2>Sessions <span class="count">1,000<\/span><\/h2>/);
});

function unreportedSession(number: number): ListedSession {
	const session: SessionAnswer = {
		number,
		agent: "Claude Code",
		startedAt: "2026-12-04T12:00:00Z",
		lastSignOfLife: "2026-12-04T12:00:00Z",
		state: "live",
	};
	return { ...session, usage: [], time: { workingMs: 0 } };
}
