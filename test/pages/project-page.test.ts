import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";

async function projectPage(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP");
	return text;
}

// The part of the page from one heading of a section to the next.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}</h2>`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

test("the Project page is an HTML page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP");

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Project page is behind the same door as the REST API", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP", "http://evil.example:4270");

	assert.equal(page.status, 403);
});

test("the Project page of a project that does not exist says so, as a page", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE");

	assert.equal(page.status, 404);
	assert.equal(page.contentType, "text/html; charset=utf-8");
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("the head has the name and the key, when the page was loaded, the Activity page and the counts", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(3);

	const page = await projectPage(portal);

	assert.match(
		page,
		/<h1>Agents Portal <span class="muted">AP<\/span><\/h1>\n<p class="muted">As of <span class="time">12:03:00<\/span>\. Reload to see it as it is now\.<\/p>\n<p><a href="\/projects\/AP\/activity">AP Activity<\/a><\/p>\n<p>1 open, 1 started, 0 done<\/p>/,
	);
});

test("the sections come in their order, each saying when it has nothing", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await projectPage(portal);

	assert.match(
		page,
		/<h2>Now<\/h2>\n<p class="muted">No session is live\.<\/p>[\s\S]*<h2>Last handoff<\/h2>\n<p class="muted">No handoff yet\.<\/p>[\s\S]*<h2>Started<\/h2>\n<p class="muted">No work item is started\.<\/p>[\s\S]*<h2>Open<\/h2>\n<p class="muted">No work item is open\.<\/p>[\s\S]*<h2>Recently done<\/h2>\n<p class="muted">No work item is done yet\.<\/p>[\s\S]*<h2>Recent sessions<\/h2>\n<p class="muted">No sessions yet\.<\/p>/,
	);
});

test("the page does not name a search", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectPage(portal);

	assert.doesNotMatch(page, /search/i);
});

test("a value from the record arrives escaped", async () => {
	const portal = new Portal();
	await portal.post("/projects", {
		key: "AP",
		name: `<script>"x"</script> & co`,
	});

	const page = await projectPage(portal);

	assert.match(page, /&lt;script&gt;&quot;x&quot;&lt;\/script&gt; &amp; co/);
	assert.doesNotMatch(page, /<script>"x"/);
});

test("a live session shows its agent, the work item it holds and for how long, and its last sign of life", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(2);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	portal.atMinute(6);

	const now = sectionOf(await projectPage(portal), "Now");

	assert.match(
		now,
		/<li>session 2, Claude Code: holds <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task, for 4 min\. Last sign of life at <span class="time">12:02:00<\/span>, 4 min ago\.<\/li>/,
	);
});

test("the live sessions come oldest first, and one that holds nothing says so", async () => {
	const portal = await portalWithTwoSessions();

	const now = sectionOf(await projectPage(portal), "Now");

	assert.match(
		now,
		/<li>session 1, Claude Code: holds nothing\.[\s\S]*<li>session 2, Claude Code: holds nothing\./,
	);
});

test("the sessions found dead are below the live ones, with the work item they held", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(40);
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });

	const now = sectionOf(await projectPage(portal), "Now");

	assert.match(
		now,
		/<li>session 3,[\s\S]*<h3>Found dead since the last handoff<\/h3>[\s\S]*<td>1<\/td><td><strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong>[^<]*<span class="muted">task<\/span> The first task<\/td><td class="time">12:00:00, 40 min ago<\/td>[\s\S]*<td>2<\/td><td>none<\/td>/,
	);
});

test("the last handoff shows its session, when, and its three sections with their line breaks", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: "Built AP-1.\nTested it.",
		learned: "",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(
		handoff,
		/<p class="muted">session 2, at <span class="time">12:05:00<\/span><\/p>\n<h3>Done<\/h3>\n<p class="text">Built AP-1\.\nTested it\.<\/p>\n<h3>Left<\/h3>\n<p class="text">What is left\.<\/p>\n<h3>Learned<\/h3>\n<p class="muted">Nothing\.<\/p>/,
	);
	assert.doesNotMatch(handoff, /<a /);
});

test("a started work item says which session holds it, or that none does", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const started = sectionOf(await projectPage(portal), "Started");

	assert.match(
		started,
		/<li><strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task, not held<\/li>\n<li><strong><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/strong> <span class="muted">task<\/span> The second task, held by session 1<\/li>/,
	);
});

test("the open work items are listed in their order, each linked", async () => {
	const portal = await portalWithTwoSessions();

	const open = sectionOf(await projectPage(portal), "Open");

	assert.match(
		open,
		/<li><strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task<\/li>\n<li><strong><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/strong>/,
	);
});

test("the recently done work items come newest first, with when they were marked done", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-2/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(9);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const done = sectionOf(await projectPage(portal), "Recently done");

	assert.match(
		done,
		/<li><strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task, done at <span class="time">12:09:00<\/span><\/li>\n<li><strong><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/strong>[^\n]*, done at <span class="time">12:05:00<\/span><\/li>/,
	);
});

test("the recent sessions come newest first, each with how it ended", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const sessions = sectionOf(await projectPage(portal), "Recent sessions");

	assert.match(
		sessions,
		/<tr><td>2<\/td><td>Claude Code<\/td><td class="time">12:00:00<\/td><td>live<\/td>[\s\S]*<tr><td>1<\/td><td>Claude Code<\/td><td class="time">12:00:00<\/td><td>handed off at 12:05:00<\/td>/,
	);
});

test("a recent session none of whose runs reported reads no data for its tokens, money and working time", async () => {
	const portal = await portalWithTwoSessions();

	const sessions = sectionOf(await projectPage(portal), "Recent sessions");

	assert.match(
		sessions,
		/<td>live<\/td><td class="muted" colspan="3">no data<\/td><\/tr>/,
	);
});
