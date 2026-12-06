import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal } from "../api/portal.ts";
import {
	captured,
	portalWithWork,
	qualityPage,
	textOf,
} from "./quality-portals.ts";

async function portalWithNothing(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	return portal;
}

// The line of the periods, as its words and what each is: a link to its page,
// or plain.
function periodsOf(page: string): string[] {
	const line = captured(/<p class="periods">([\s\S]*?)<\/p>/, page);
	return [
		...line.matchAll(
			/<a href="([^"]*)">([^<]*)<\/a>|<span class="current">([^<]*)<\/span>/g,
		),
	].map(([, href, linked, plain]) =>
		plain === undefined ? `${linked} -> ${href}` : `${plain} (plain)`,
	);
}

test("the Quality page is served with its title, its heading, its project and when it was loaded", async () => {
	const portal = await portalWithNothing();
	portal.atMinute(3);

	const page = await portal.getPage("/projects/AP/totals");

	assert.deepEqual(
		[
			page.status,
			page.contentType,
			captured(/<title>(.*)<\/title>/, page.text),
		],
		[200, "text/html; charset=utf-8", "AP Quality"],
	);
	assert.match(
		page.text,
		/<p class="crumbs"><a href="\/projects\/AP">AP<\/a><\/p>\n<h1>Quality<\/h1>\n<p class="muted">As of <span class="time">12:03:00<\/span>\. Reload to see it as it is now\.<\/p>/,
	);
});

test("the page of everything shows its own name plain, the other two as links, and no start", async () => {
	const portal = await portalWithNothing();

	const page = await qualityPage(portal);

	assert.deepEqual(periodsOf(page), [
		"Last 7 days -> /projects/AP/totals?days=7",
		"Last 30 days -> /projects/AP/totals?days=30",
		"Everything (plain)",
	]);
	assert.doesNotMatch(page, /Since/);
});

test("the page of the last 7 days shows its own name plain, the others as links, and when the period starts", async () => {
	const portal = await portalWithNothing();

	const page = await qualityPage(portal, "?days=7");

	assert.deepEqual(periodsOf(page), [
		"Last 7 days (plain)",
		"Last 30 days -> /projects/AP/totals?days=30",
		"Everything -> /projects/AP/totals",
	]);
	assert.match(page, /Since <span class="time">2026-11-27 12:00:00<\/span>/);
});

test("the page of the last 30 days shows its own name plain and when the period starts, with its date", async () => {
	const portal = await portalWithNothing();

	const page = await qualityPage(portal, "?days=30");

	assert.deepEqual(periodsOf(page), [
		"Last 7 days -> /projects/AP/totals?days=7",
		"Last 30 days (plain)",
		"Everything -> /projects/AP/totals",
	]);
	assert.match(page, /Since <span class="time">2026-11-04 12:00:00<\/span>/);
});

test("a days that is not a period is refused by the page, with the three links and no first line", async () => {
	const portal = await portalWithNothing();

	for (const query of ["?days=14", "?days="]) {
		const page = await portal.getPage(`/projects/AP/totals${query}`);

		assert.equal(page.status, 400, query);
		assert.match(page.text, /<title>No such period<\/title>/, query);
		assert.match(page.text, /<h1>No such period<\/h1>/, query);
		assert.match(
			page.text,
			/<p>The Quality page shows the last 7 days, the last 30 days or everything\.<\/p>/,
			query,
		);
		assert.deepEqual(
			periodsOf(page.text),
			[
				"Last 7 days -> /projects/AP/totals?days=7",
				"Last 30 days -> /projects/AP/totals?days=30",
				"Everything -> /projects/AP/totals",
			],
			query,
		);
		assert.doesNotMatch(page.text, /<p class="crumbs"/, query);
	}
});

test("a project that does not exist gets 404 for a period and 400 for a days that is none", async () => {
	const portal = new Portal();

	const statuses = [];
	for (const query of ["", "?days=7", "?days=14"]) {
		statuses.push(
			(await portal.getPage(`/projects/NOPE/totals${query}`)).status,
		);
	}

	assert.deepEqual(statuses, [404, 404, 400]);
});

test("the page of a project that does not exist says so, as the Project page does", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/totals?days=30");

	assert.match(page.text, /There is no project with the key NOPE/);
});

test("the periods of a project that does not exist, refused, lead to the pages of its key", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/totals?days=14");

	assert.deepEqual(
		periodsOf(page.text)[0],
		"Last 7 days -> /projects/NOPE/totals?days=7",
	);
});

test("with the last 7 days, a figure, a row and a week from before them are not on the page", async () => {
	const portal = await portalWithWork();
	portal.atMinute(20 * 24 * 60);

	const page = await qualityPage(portal, "?days=7");

	assert.doesNotMatch(page, /2026-11-30/);
	assert.match(page, /<span class="figure-number">\$0\.00<\/span>/);
	assert.match(textOf(page), /No work item was marked done in this period\./);
	assert.match(textOf(page), /No defect was found in this period\./);
});

test("the Project page, the Item page and the Activity page are served as before, beside the Quality page", async () => {
	const portal = await portalWithWork();

	const statuses = [];
	for (const path of [
		"/projects/AP",
		"/projects/AP/items/AP-1",
		"/projects/AP/activity",
		"/projects/AP/totals",
	]) {
		statuses.push((await portal.getPage(path)).status);
	}

	assert.deepEqual(statuses, [200, 200, 200, 200]);
});
