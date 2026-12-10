import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, task } from "../api/portal.ts";
import { FIXTURE_SESSION_ID, fixtureBatch } from "../telemetry/batches.ts";

// Minutes after noon of 2026-12-04 to 16:10 of the next day, just before the
// fixture batches were made, and to 16:12, just after.
const MINUTE_BEFORE_FIXTURES = 28 * 60 + 10;
const MINUTE_AFTER_FIXTURES = 28 * 60 + 12;

async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

// The project AP with its task AP-1 of the title given, claimed by session 1,
// which is led by the Claude Code session of the fixture batches.
async function portalWithClaim(title = "The first task"): Promise<Portal> {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/items", task(title));
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	return portal;
}

// The project AP, led by the Claude Code session of the fixture batches,
// whose Explore sub-agent ran from 16:11:13 to 16:11:16.
async function portalWithFinishedSubAgent(): Promise<Portal> {
	const portal = await portalWithProject();
	portal.atMinute(MINUTE_BEFORE_FIXTURES);
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atMinute(MINUTE_AFTER_FIXTURES);
	await portal.postLogs(fixtureBatch("first-batch"));
	await portal.postLogs(fixtureBatch("second-batch"));
	return portal;
}

async function activityPage(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP/activity");
	return text;
}

test("the Activity page is an HTML page", async () => {
	const portal = await portalWithProject();

	const page = await portal.getPage("/projects/AP/activity");

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Activity page is behind the same door as the REST API", async () => {
	const portal = await portalWithProject();

	const page = await portal.getPage(
		"/projects/AP/activity",
		"http://evil.example:4270",
	);

	assert.equal(page.status, 403);
});

test("the Activity page of a project that does not exist says so, as a page", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/activity");

	assert.equal(page.status, 404);
	assert.equal(page.contentType, "text/html; charset=utf-8");
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("a value from the record arrives escaped", async () => {
	const portal = await portalWithClaim(`<script>alert("x")</script> & co`);

	const page = await activityPage(portal);

	assert.match(
		page,
		/&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; co/,
	);
	assert.doesNotMatch(page, /<script>alert/);
});

test("a live session shows the work item it holds, linked to its Item page, and for how long", async () => {
	const portal = await portalWithClaim();
	portal.atMinute(4);

	const page = await activityPage(portal);

	assert.match(
		page,
		/<span class="name"><a href="\/projects\/AP\/sessions\/1">Session 1<\/a><\/span><span class="muted">Claude Code<\/span><span class="mark green">live<\/span>/,
	);
	assert.match(
		page,
		/Holds <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task <span class="muted">for 4 min<\/span>/,
	);
});

test("a live session shows its main run and its sub-agent's finished run", async () => {
	const portal = await portalWithFinishedSubAgent();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<tr><td><span class="mark violet">main<\/span><\/td><td class="time">16:10:00<\/td><td><span class="mark green">running<\/span> for 2 min<\/td><td><div>claude-haiku-5-5, medium<\/div><\/td><td class="time">42 s ago<\/td><td>Agent, 43 s ago<\/td><td class="number"><span title="[^"]*">53,943<\/span><\/td><td class="number">under \$0\.01<\/td><\/tr>/,
	);
	assert.match(
		page,
		/<tr><td><span class="mark grey">Explore<\/span><\/td><td class="time">16:11:13<\/td><td>finished 16:11:16, ran 3 s<\/td><td><div>claude-haiku-5-5, medium<\/div><\/td><td class="time">43 s ago<\/td><td>Bash, 44 s ago<\/td><td class="number"><span title="[^"]*">33,070<\/span><\/td><td class="number">under \$0\.01<\/td><\/tr>/,
	);
	assert.match(
		page,
		/Tokens<\/span> <b><span title="[^"]*">87,013<\/span><\/b><\/span><span><span class="muted">Money \(estimate\)<\/span> <b>under \$0\.01<\/b>/,
	);
});

test("a session with no reports reads no data", async () => {
	const portal = await portalWithClaim();

	const page = await activityPage(portal);

	assert.match(
		page,
		/Tokens<\/span> <b>no data<\/b><\/span><span><span class="muted">Money \(estimate\)<\/span> <b>no data<\/b>/,
	);
	assert.match(page, /<td class="muted" colspan="5">no data<\/td>/);
});

test("a dead session is listed as found dead, not as live", async () => {
	const portal = await portalWithClaim();
	portal.atMinute(40);

	const page = await activityPage(portal);

	assert.match(page, /No session is live\./);
	assert.match(
		page,
		/<section class="panel"><h2>Sessions<\/h2>[\s\S]*<h3>Found dead since the last handoff<\/h3>[\s\S]*<td><a href="\/projects\/AP\/sessions\/1">1<\/a><\/td><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="mark violet">task<\/span> The first task<\/td><td class="time">12:00:00, 40 min ago<\/td>/,
	);
});

test("the feed shows each thing that happened as a sentence, newest first, with its work items linked", async () => {
	const portal = await portalWithClaim();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<td class="who"><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><span class="mark amber">claimed<\/span> claimed <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span><\/td>[\s\S]*<td class="who"><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><span class="mark grey">session<\/span> took the lead<\/td>[\s\S]*<td class="who">an API caller<\/td><td><span class="mark grey">change<\/span> created <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span><\/td>/,
	);
});

test("the feed tells an edit by what it changed, and names its work item, linked, with its title", async () => {
	const portal = await portalWithClaim();
	await portal.post("/projects/AP/items/AP-1/edit", {
		kind: "feature",
		title: "A clearer title",
		session: 1,
	});

	const page = await activityPage(portal);

	assert.match(
		page,
		/<tr class="strip-[a-z]+"><td class="time">12:00:00<\/td><td class="who"><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><span class="mark grey">change<\/span> changed the title and the kind of <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(A clearer title\)<\/span><\/td>/,
	);
});

test("an empty project says there is no live session and nothing in the feed", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(page, /No session is live\./);
	assert.match(page, /Nothing has happened yet\./);
	assert.doesNotMatch(page, /Found dead/);
});

// The head of the page, as the page has it.
function headOf(page: string): string {
	return /<header class="page-head">[\s\S]*?<\/header>/.exec(page)?.[0] ?? "";
}

test("the head names the project, linked to its page, with its key and the page", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(
		headOf(page),
		/<h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span> Activity<\/h1>/,
	);
	assert.doesNotMatch(page, /<p><a href="\/projects\/AP">AP<\/a><\/p>/);
});

test("the head says Live and the time of the update as a clock, and what the dot says under the pointer", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(
		headOf(page),
		/<div class="freshness live" title="The page updates itself every 5 seconds\."><span class="dot"><\/span> <span class="word">Live<\/span> <span class="clock time">12<span class="colon">:<\/span>00<span class="colon">:<\/span>00<\/span><\/div>/,
	);
});

test("the head has the red line for a portal that does not answer, hidden until then, and the notice at the top is gone", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(
		headOf(page),
		/<div class="freshness down"[^>]* hidden><span class="dot"><\/span> The portal has not answered since <span class="clock"><\/span>, showing what it last got<\/div>/,
	);
	assert.doesNotMatch(page, /The portal does not answer/);
});

test("the head is inside the part the page's script puts in place, with the line of Telegram", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<main class="wide">\n<header class="page-head">[\s\S]*<div class="tg">[\s\S]*<\/header>/,
	);
});

test("the page's script asks again at the interval", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(page, /const UPDATE_INTERVAL_MS = 5000;/);
});

test("the page's script stops an ask after 10 seconds and the switch's call after 20", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(page, /const ASK_LIMIT_MS = 10000;/);
	assert.match(page, /const CALL_LIMIT_MS = 20000;/);
});

test("the feed names a work item by the title it has now, in its entries from before the title was edited", async () => {
	const portal = await portalWithClaim();
	await portal.post("/projects/AP/items/AP-1/edit", {
		title: "A clearer title",
	});

	const page = await activityPage(portal);

	assert.match(
		page,
		/<td><span class="mark grey">change<\/span> created <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(A clearer title\)<\/span><\/td>/,
	);
});

test("a sub-agent that finished has one line in the feed, saying how long it ran", async () => {
	const portal = await portalWithFinishedSubAgent();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<td><span class="mark blue">sub-agent<\/span> the Explore sub-agent ran for 3 s<\/td>/,
	);
	assert.doesNotMatch(page, /sub-agent started/);
});

test("a session's finished runs are folded under their count, its running ones not", async () => {
	const portal = await portalWithFinishedSubAgent();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<td><span class="mark violet">main<\/span><\/td>[\s\S]*<details id="finished-runs-of-session-1">\n<summary>1 finished run<\/summary>\n<table>[\s\S]*<td><span class="mark grey">Explore<\/span><\/td>[\s\S]*<\/table>\n<\/details>/,
	);
});

test("the page carries the script that keeps open folds open", async () => {
	const portal = await portalWithProject();

	const page = await activityPage(portal);

	assert.match(page, /function keepOpenFolds\(oldMain, newPage\)/);
});

// The project AP with its task AP-1 claimed by session 1, a commit of AP-1
// that arrived pushed, its child on main, and then the push of the child.
async function portalWithPushedCommits(): Promise<Portal> {
	const portal = await portalWithClaim();
	const first = "c1".padStart(40, "0");
	const second = "c2".padStart(40, "0");
	const commit = (id: string, parents: string[]) => ({
		id,
		parents,
		message: "AP-1: a change",
		author: "Ada Lovelace",
		at: "2026-12-04T12:00:00Z",
	});
	const repository = "/projects/AP/repository";
	await portal.post(repository, {
		commits: [commit(first, []), commit(second, [first])],
		branches: [
			{ name: "main", tip: second },
			{ name: "main", remote: "origin", tip: first },
		],
	});
	await portal.post(repository, {
		commits: [],
		branches: [
			{ name: "main", tip: second },
			{ name: "main", remote: "origin", tip: second },
		],
	});
	return portal;
}

test("the feed shows commits and pushes, each a line, and leaves out no entry", async () => {
	const portal = await portalWithPushedCommits();

	const page = await activityPage(portal);

	assert.match(
		page,
		/<td class="who"><\/td><td><span class="mark violet">push<\/span> 1 commit was pushed to origin\/main<\/td><\/tr>\n<tr class="strip-[a-z]+"><td class="time">12:00:00<\/td><td class="who"><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><span class="mark violet">commit<\/span> committed 0000000 on main: <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a>: a change<\/td><\/tr>\n<tr class="strip-[a-z]+"><td class="time">12:00:00<\/td><td class="who"><\/td><td><span class="mark violet">commit<\/span> 1 commit arrived that was already pushed<\/td>/,
	);
	assert.equal(
		page.match(/<tr class="strip-[a-z]+"><td class="time">/g)?.length,
		6,
	);
});

test("the Activity page's main is wide", async () => {
	const { text } = await (await portalWithProject()).getPage(
		"/projects/AP/activity",
	);

	assert.match(text, /<main class="wide">/);
});
