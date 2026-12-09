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

test("the head has the name and the key, the counts, the links, and the commits not pushed", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const page = await projectPage(portal);

	assert.match(
		page,
		/<header class="page-head project-head">\n<div class="title">\n<h1>Agents Portal <span class="key">AP<\/span><\/h1>\n<div class="figures mini"><div class="figure grey"><span class="figure-number">1<\/span> open<\/div><div class="figure amber"><span class="figure-number">1<\/span> started<\/div><div class="figure green"><span class="figure-number">0<\/span> done<\/div><\/div>\n<div class="links"><a href="\/projects\/AP\/activity">Activity<\/a> <span class="muted">·<\/span> <a href="\/projects\/AP\/totals">Quality<\/a> <span class="muted">·<\/span> <a href="\/projects\/AP\/worktrees">Worktrees<\/a><\/div>\n<div class="muted small">/,
	);
});

test("the head says when the page was loaded as a clock, with the pointer text that says it does not update", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const page = await projectPage(portal);

	assert.match(
		page,
		/<div class="freshness asof" title="This page does not update itself\. Reload to see it as it is now\."><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span> <span class="muted small">· reload to see it now<\/span><\/div>\n<form class="search"/,
	);
	assert.doesNotMatch(page, /Reload to see it as it is now\.<\/p>/);
});

test("the head has no link above the title and no Search section", async () => {
	const portal = await portalWithTwoSessions();

	const page = await projectPage(portal);

	assert.doesNotMatch(page, /AP Activity|AP Quality|<h2>Search<\/h2>/);
});

test("the sections are panels, Now beside Last handoff and Slices beside Epics, then the rest in their order, each saying when it has nothing", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await projectPage(portal);

	assert.match(
		page,
		/<div class="two">\n<section class="panel"><h2>Now<\/h2><div class="panel-body">\n<p class="muted">No session is live\.<\/p>[\s\S]*<h2>Last handoff<\/h2>[\s\S]*No handoff yet\.[\s\S]*<\/div>\n<div class="two">\n<section class="panel"><h2>Slices<\/h2>[\s\S]*<h2>Epics<\/h2>[\s\S]*<\/div>\n<section class="panel"><h2>Started<\/h2><div class="panel-body">\n<p class="muted">No work item is started\.<\/p>[\s\S]*<h2>Open<\/h2><div class="panel-body">\n<p class="muted">No work item is open\.<\/p>[\s\S]*<h2>Recently done<\/h2><div class="panel-body">\n<p class="muted">No work item is done yet\.<\/p>[\s\S]*<h2>Recent sessions<\/h2><div class="panel-body">\n<p class="muted">No sessions yet\.<\/p>/,
	);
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

test("a live session is a row: its agent, the work item it holds and for how long, and its last sign of life", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(2);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	portal.atMinute(6);

	const now = sectionOf(await projectPage(portal), "Now");

	assert.match(
		now,
		/<tr><td><a href="\/projects\/AP\/sessions\/2">2<\/a><\/td><td>Claude Code<\/td><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="mark violet">task<\/span> The first task<\/td><td class="number">4 min<\/td><td class="time">12:02:00, 4 min ago<\/td><\/tr>/,
	);
});

test("the live sessions come oldest first, and one that holds nothing says so", async () => {
	const portal = await portalWithTwoSessions();

	const now = sectionOf(await projectPage(portal), "Now");

	assert.match(
		now,
		/<tr><td><a href="\/projects\/AP\/sessions\/1">1<\/a><\/td><td>Claude Code<\/td><td><span class="muted">nothing<\/span><\/td><td class="number"><\/td>[\s\S]*<tr><td><a href="\/projects\/AP\/sessions\/2">2<\/a><\/td><td>Claude Code<\/td><td><span class="muted">nothing<\/span><\/td>/,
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
		/<tr><td><a href="\/projects\/AP\/sessions\/3">3<\/a><\/td>[\s\S]*<h3>Found dead since the last handoff<\/h3>[\s\S]*<td><a href="\/projects\/AP\/sessions\/1">1<\/a><\/td><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="mark violet">task<\/span> The first task<\/td><td class="time">12:00:00, 40 min ago<\/td>[\s\S]*<td><a href="\/projects\/AP\/sessions\/2">2<\/a><\/td><td>none<\/td>/,
	);
});

test("the last handoff is a card: its session, handed off at and the time as a clock, then Done and Learned folded and Left open", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(
		handoff,
		/<div class="session-head"><span class="name"><a href="\/projects\/AP\/sessions\/2">Session 2<\/a><\/span><span class="muted">handed off at<\/span> <span class="clock time">12<span class="colon">:<\/span>05<span class="colon">:<\/span>00<\/span><\/div>\n<div class="handoff-body">\n<details>\n<summary>Done<\/summary>\n[\s\S]*<\/details>\n<h3>Left<\/h3>\n<p class="text">What is left\.<\/p>\n[\s\S]*<details>\n<summary>Learned<\/summary>/,
	);
});

test("a line of the last handoff that starts with a dash is an entry of a list, and the fold counts the entries", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: "Built AP-1.\n\n- Tested it.\n- Wrote it down.",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(
		handoff,
		/<summary>Done \(2\)<\/summary>\n<p class="text">Built AP-1\.<\/p>\n<ul><li>Tested it\.<\/li>\n<li>Wrote it down\.<\/li>\n<\/ul>/,
	);
	assert.doesNotMatch(
		handoff.replace(/<a href="\/projects\/AP\/sessions\/\d+">[^<]*<\/a>/g, ""),
		/<a /,
	);
});

test("the fold of Learned counts its entries", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		learned: "- One.\n- Two.\n- Three.",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(handoff, /<summary>Learned \(3\)<\/summary>/);
});

test("a line of the last handoff that is no list entry keeps its spacing", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		left: "  Indented  twice.",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(handoff, /<p class="text"> {2}Indented {2}twice\.<\/p>/);
});

test("the text of the last handoff arrives escaped, in a list entry and in a plain line", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: `<b>"plain"</b>\n- <i>entry</i> & co`,
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(
		handoff,
		/<p class="text">&lt;b&gt;&quot;plain&quot;&lt;\/b&gt;<\/p>\n<ul><li>&lt;i&gt;entry&lt;\/i&gt; &amp; co<\/li>/,
	);
	assert.doesNotMatch(handoff, /<b>|<i>/);
});

test("a part of the last handoff that holds only blank lines reads Nothing and is not folded", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: "\n",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(handoff, /<h3>Done<\/h3>\n<p class="muted">Nothing\.<\/p>/);
	assert.doesNotMatch(handoff, /<summary>Done/);
});

test("an empty part of the last handoff reads Nothing and is not folded", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		learned: "",
	});

	const handoff = sectionOf(await projectPage(portal), "Last handoff");

	assert.match(handoff, /<h3>Learned<\/h3>\n<p class="muted">Nothing\.<\/p>/);
});

test("a started work item is a row that says which session holds it, or that none does", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const started = sectionOf(await projectPage(portal), "Started");

	assert.match(
		started,
		/<thead><tr><th>Id<\/th><th>Kind<\/th><th>Title<\/th><th>Held by<\/th><th>Slice<\/th><\/tr><\/thead>\n<tbody><tr><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The first task<\/td><td>not held<\/td><td><\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The second task<\/td><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><\/td><\/tr>/,
	);
});

test("the open work items are listed in their order, each linked", async () => {
	const portal = await portalWithTwoSessions();

	const open = sectionOf(await projectPage(portal), "Open");

	assert.match(
		open,
		/<thead><tr><th>Id<\/th><th>Kind<\/th><th>Title<\/th><\/tr><\/thead>\n<tbody><tr><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The first task<\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td>/,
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
		/<thead><tr><th>Id<\/th><th>Kind<\/th><th>Title<\/th><th>Done at<\/th><th>Slice<\/th><\/tr><\/thead>\n<tbody><tr><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The first task<\/td><td class="time">12:09:00<\/td><td><\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td>[^\n]*<td class="time">12:05:00<\/td>/,
	);
});

test("the tables of work items of the Project page have a kind pill and no row strip", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const page = await projectPage(portal);

	assert.deepEqual(
		[
			sectionOf(page, "Started").includes('<span class="kind-pill k-task">'),
			sectionOf(page, "Open").includes('<span class="kind-pill k-task">'),
			page.includes('<tr class="row-'),
		],
		[true, true, false],
	);
});

test("the recent sessions come newest first, each with how it ended as a mark", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const sessions = sectionOf(await projectPage(portal), "Recent sessions");

	assert.match(
		sessions,
		/<tr><td><a href="\/projects\/AP\/sessions\/2">2<\/a><\/td><td>Claude Code<\/td><td class="time">12:00:00<\/td><td><span class="mark green">live<\/span><\/td>[\s\S]*<tr><td><a href="\/projects\/AP\/sessions\/1">1<\/a><\/td><td>Claude Code<\/td><td class="time">12:00:00<\/td><td><span class="mark grey">handed off<\/span> at 12:05:00<\/td>/,
	);
});

test("a recent session none of whose runs reported reads no data for its tokens, money and working time", async () => {
	const portal = await portalWithTwoSessions();

	const sessions = sectionOf(await projectPage(portal), "Recent sessions");

	assert.match(
		sessions,
		/live<\/span><\/td><td class="muted" colspan="3">no data<\/td><\/tr>/,
	);
});
