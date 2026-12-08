import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "../api/portal.ts";
import { batchOf } from "../telemetry/batches.ts";
import {
	mainRequest,
	portalWithSessionHoldingAP1,
	portalWithWork,
	textOf,
} from "./quality-portals.ts";

const SILENCE_LIMIT_MINUTES = 30;

async function sessionPage(
	portal: Portal,
	session: number | string = 1,
): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP/sessions/${session}`);
	return text;
}

// The panel of a heading, which may have a count after its words, up to the
// next panel.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
	assert.notEqual(start, -1, `The page has no section ${heading}.`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

// The text of a panel, line by line.
function panelText(page: string, heading: string): string {
	return textOf(sectionOf(page, heading));
}

test("the Session page is an HTML page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP/sessions/1");

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Session page is behind the same door as the REST API", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage(
		"/projects/AP/sessions/1",
		"http://evil.example:4270",
	);

	assert.equal(page.status, 403);
});

test("the head links to the Project page and says Session n, with the time the page was loaded", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(7);

	const page = await sessionPage(portal, 2);

	assert.match(
		page,
		/<h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span><\/h1><span class="where">Session 2<\/span>/,
	);
	assert.match(
		page,
		/<span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>07/,
	);
});

test("a session the project does not have gets the page that says so, with 404", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP/sessions/9");

	assert.equal(page.status, 404);
	assert.match(
		page.text,
		/<p><a href="\/projects\/AP">AP<\/a><\/p>[\s\S]*<h1>No such session<\/h1>\n<p>Project AP has no session 9\.<\/p>/,
	);
});

test("a number that is not a whole number from 1 gets the same page, without the API being asked", async () => {
	const portal = await portalWithTwoSessions();

	for (const number of [
		"two",
		"0",
		"01",
		"-1",
		"1.5",
		"99999999999999999999",
	]) {
		const page = await portal.getPage(`/projects/AP/sessions/${number}`);

		assert.equal(page.status, 404, number);
		assert.match(page.text, /<h1>No such session<\/h1>/, number);
		assert.match(page.text, new RegExp(`has no session ${number}\\.`), number);
	}
});

test("the same number in a project that has no such session gets the page that says so", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/XY/sessions/1");

	assert.equal(page.status, 404);
	assert.match(page.text, /Project XY has no session 1\./);
});

test("a project that does not exist gets the page that says the project is missing", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/NOPE/sessions/1");

	assert.equal(page.status, 404);
	assert.match(page.text, /<h1>No such project<\/h1>/);
});

test("a live session has its agent, when it started, its last sign of life and the work item it holds, linked", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(4);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(6);

	const page = await sessionPage(portal);

	assert.match(
		page,
		/<h2 class="subject-title">Session 1 <span class="muted">Claude Code<\/span><\/h2><div class="subject-state"><span class="mark green">live<\/span>/,
	);
	assert.match(
		page,
		/<p>Started at <span class="time">12:00:00<\/span>\. Last sign of life at <span class="time">12:04:00<\/span>, 2 min ago\.<\/p>/,
	);
	assert.match(
		page,
		/<p>Holds <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task<\/p>/,
	);
});

test("a live session that holds nothing has no line for it", async () => {
	const portal = await portalWithTwoSessions();

	const page = await sessionPage(portal);

	assert.doesNotMatch(page, /Holds/);
});

test("a session found dead says when it was last seen, holds nothing, and has its last claim ended", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const page = await sessionPage(portal);

	assert.match(page, /<span class="mark red">found dead<\/span>/);
	assert.match(
		page,
		/Last seen at <span class="time">12:00:00<\/span>, 30 min ago\./,
	);
	assert.doesNotMatch(page, /Holds/);
	assert.match(
		sectionOf(page, "Work items held"),
		/<td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> The first task<\/td><td class="time">12:00:00<\/td><td class="time">12:00:00<\/td><td class="time">0 s<\/td>/,
	);
});

test("an ended session says when it handed off", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(9);
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const page = await sessionPage(portal);

	assert.match(page, /<span class="mark grey">handed off<\/span>/);
	assert.match(page, /Handed off at <span class="time">12:09:00<\/span>\./);
});

test("a session that held no work item says so", async () => {
	const portal = await portalWithTwoSessions();

	const section = sectionOf(await sessionPage(portal), "Work items held");

	assert.match(section, /<p class="muted">It held no work item\.<\/p>/);
	assert.doesNotMatch(section, /<table>/);
});

test("each claim is a row, oldest first, with its work item linked and titled, its times and its length", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(8);

	const section = sectionOf(await sessionPage(portal), "Work items held");

	assert.match(
		section,
		/<h2>Work items held <span class="count">2<\/span><\/h2>/,
	);
	assert.match(
		section,
		/<tr><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a> The second task<\/td><td class="time">12:00:00<\/td><td class="time">12:05:00<\/td><td class="time">5 min<\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> The first task<\/td><td class="time">12:05:00<\/td><td>still held<\/td><td class="time">3 min<\/td><\/tr>/,
	);
});

test("a work item the session regained after being found dead has a row for each claim", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await portal.get("/projects/AP/briefing?session=1");

	const section = sectionOf(await sessionPage(portal), "Work items held");

	assert.equal([...section.matchAll(/items\/AP-1">AP-1/g)].length, 2);
	assert.match(section, /<td>still held<\/td>/);
});

test("the title of a claim on a work item since archived is shown", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/archive", {});

	const section = sectionOf(await sessionPage(portal), "Work items held");

	assert.match(section, /AP-1<\/a> The first task<\/td>/);
});

test("the runs have a column for working time, and each run its own", async () => {
	const portal = await portalWithWork();

	const section = sectionOf(await sessionPage(portal), "Runs");

	assert.match(
		section,
		/<th class="number">Money \(estimate\)<\/th><th class="number">Working time<\/th>/,
	);
	assert.match(
		section,
		/<span class="mark violet">main<\/span>[\s\S]*<td class="number">4 min<\/td><\/tr>/,
	);
	assert.match(
		section,
		/<span class="mark blue">developer<\/span>[\s\S]*<td class="number">1 min<\/td><\/tr>/,
	);
});

test("the runs of a live session that have no finish are running, not stopped", async () => {
	const portal = await portalWithWork();
	portal.atMinute(20);

	const section = sectionOf(await sessionPage(portal), "Runs");

	assert.match(section, /<span class="mark green">running<\/span> for /);
	assert.doesNotMatch(section, /stopped/);
});

test("a run with no finish in a session found dead has stopped, with the session's last sign of life, and is not running", async () => {
	const portal = await portalWithWork();
	portal.atMinute(60);

	const section = sectionOf(await sessionPage(portal), "Runs");

	assert.equal(
		[...section.matchAll(/stopped, last seen at 12:14:00/g)].length,
		3,
	);
	assert.doesNotMatch(section, /mark green">running/);
});

test("the runs of a session that handed off are finished, with all in one table", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const section = sectionOf(await sessionPage(portal), "Runs");

	assert.doesNotMatch(section, /stopped|<details/);
	assert.equal([...section.matchAll(/finished 12:/g)].length, 3);
});

test("the cost and time are the working time, the waiting, what went on no work item and the portal's share, with the estimates marked", async () => {
	const portal = await portalWithWork();
	portal.atMinute(20);

	const text = panelText(await sessionPage(portal), "Cost and time");

	assert.match(text, /Working time: 6 min\. Waiting: 5 min\./);
	assert.match(
		text,
		/On no work item: 100 tokens, \$0\.25 \(estimate\), 0 s of working time\./,
	);
	assert.match(
		text,
		/The portal's own share of its tokens: 31\.25% \(estimate\), 1 call\./,
	);
});

test("a session with no report reads no data for its times, its tokens on no work item and the portal's share, never 0", async () => {
	const portal = await portalWithTwoSessions();

	const text = panelText(await sessionPage(portal), "Cost and time");

	assert.equal(
		text,
		[
			"Cost and time",
			"Working time: no data. Waiting: no data.",
			"On no work item: no data.",
			"The portal's own share of its tokens: no data.",
		].join("\n"),
	);
});

test("a session with a report but nothing on no work item reads none recorded, which is not no data", async () => {
	const portal = await portalWithWork();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const text = panelText(await sessionPage(portal), "Cost and time");

	assert.doesNotMatch(text, /Waiting: no data/);
	assert.match(text, /On no work item: /);
});

test("a session still alive has no handoff yet, and one found dead says so", async () => {
	const portal = await portalWithTwoSessions();
	assert.match(
		sectionOf(await sessionPage(portal), "Handoff"),
		/<p class="muted">No handoff yet\.<\/p>/,
	);

	portal.atMinute(SILENCE_LIMIT_MINUTES);

	assert.match(
		sectionOf(await sessionPage(portal), "Handoff"),
		/<p class="muted">No handoff: it was found dead\.<\/p>/,
	);
});

test("a session that handed off has its done, left and learned as the Project page shows the last handoff", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: "Built AP-1.\n\n- Tested it.\n- Wrote it down.",
	});

	const section = sectionOf(await sessionPage(portal, 2), "Handoff");

	assert.match(section, /<div class="session handoff">/);
	assert.match(section, /<summary>Done \(2\)<\/summary>/);
	assert.match(section, /<h3>Left<\/h3>\n<p class="text">What is left\.<\/p>/);
	assert.match(section, /<summary>Learned<\/summary>/);
});

test("the portal's share reads no data while the session has no tokens, even with calls measured", async () => {
	const portal = await portalWithTwoSessions();
	await portal.measureToolCall(1, 100, 400);

	const text = panelText(await sessionPage(portal), "Cost and time");

	assert.match(text, /The portal's own share of its tokens: no data\./);
});

test("the portal's share reads no calls when the session has tokens and no call was measured", async () => {
	const portal = await portalWithSessionHoldingAP1();
	await portal.postLogs(batchOf(mainRequest(4, 2)));

	const text = panelText(await sessionPage(portal), "Cost and time");

	assert.match(text, /The portal's own share of its tokens: no calls\./);
});
