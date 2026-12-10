import assert from "node:assert/strict";
import { test } from "node:test";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { noon, Portal, task } from "../api/portal.ts";
import {
	batchOf,
	FIXTURE_SESSION_ID,
	subAgentRequest,
} from "../telemetry/batches.ts";

// The section "Work" on the whole Activity page, made from real answers of
// the portal.

async function portalWithProject(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

// AP-1 in slice 1, claimed by session 1, whose main agent has not reported
// and whose developer sub-agent reported at 12:01; AP-2 finished today by session 2; AP-3 open. The clock stands at
// 12:02.
async function portalAtWork(): Promise<Portal> {
	const portal = await portalWithProject();
	await portal.post("/projects/AP/slices", {
		title: "You watch the work",
		description: "",
	});
	for (const title of ["The first", "The second", "The third"]) {
		await portal.post("/projects/AP/items", task(title));
	}
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/finish", { session: 2 });
	portal.atMinute(1);
	await portal.postLogs(
		batchOf(subAgentRequest(noon.add({ minutes: 1 }), "dev-1", "developer")),
	);
	portal.atMinute(2);
	return portal;
}

async function activityPage(portal: Portal): Promise<string> {
	return (await portal.getPage("/projects/AP/activity")).text;
}

test("the section stands above Sessions, inside the part the page's script puts in place", async () => {
	const page = await activityPage(await portalWithProject());

	const places = [
		'<main class="wide">',
		"<h2>Work",
		'<section class="panel"><h2>Sessions</h2>',
		"</main>",
	].map((part) => page.indexOf(part));

	assert.equal(places.includes(-1), false);
	assert.deepEqual(
		places,
		places.toSorted((one, other) => one - other),
	);
});

test("the page of a project with no work item has the heading and its three lines", async () => {
	const page = await activityPage(await portalWithProject());

	assert.match(
		page,
		/<h2>Work<\/h2><div class="panel-body">\n<p class="muted">No work item is under way\.<\/p>\n<p class="muted">No work item was finished today\.<\/p>\n<p class="muted">No work item is open\.<\/p>\n<\/div><\/section>\n<section class="panel"><h2>Sessions<\/h2>/,
	);
});

test("a real answer makes the section with its row, its fold and its line", async () => {
	const page = await activityPage(await portalAtWork());

	assert.match(
		page,
		/<h2>Work <span class="count">1 under way, 1 of them held<\/span><\/h2>/,
	);
	assert.match(
		page,
		/<tr><td><strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="mark violet">task<\/span> The first<div class="said muted"><a href="\/projects\/AP\/slices\/1">slice 1<\/a>, You watch the work<\/div><\/td><td class="who"><a href="\/projects\/AP\/sessions\/1">session 1<\/a><div class="said muted">for 2 min<\/div><\/td><td class="who"><div><span class="mark violet">main<\/span> no data<\/div><div><span class="mark blue">developer<\/span> running for 1 min, last report 1 min ago<\/div><\/td><td><span class="time">2 min ago<\/span> <span class="muted">·<\/span> <a href="\/projects\/AP\/sessions\/1">session 1<\/a> <span class="mark amber">claimed<\/span> claimed<\/td><\/tr>/,
	);
	assert.match(
		page,
		/<summary>1 finished today<\/summary>[\s\S]*<tr><td class="time">12:00:00<\/td><td><strong><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/strong>/,
	);
	assert.match(
		page,
		/<p><a href="\/projects\/AP">1 open work item<\/a> <span class="muted">waits on the Project page\.<\/span><\/p>\n<\/div><\/section>\n<section class="panel"><h2>Sessions<\/h2>/,
	);
});

test("the feed's rows of a page with the section are as they were", async () => {
	const portal = await portalAtWork();
	const { body } = await portal.get("/projects/AP/activity");
	const feed = new FeedSection(new TimeText("UTC", body.asOf), "AP");

	const page = await activityPage(portal);

	assert.ok(page.includes(feed.render(body.feed).toString()));
});
