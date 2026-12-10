import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";

type RowLink = { readonly text: string; readonly address?: string };

const ROW_PARTS =
	/<a href="(?<address>[^"]*)">(?<link>[^<]*)<\/a>|<span class="here" aria-current="page">(?<marked>[^<]*)<\/span>|(?<bar><span class="bar"><\/span>)/g;

// The row of a page: each link with its address, the marked one with none.
function rowOf(page: string): RowLink[] {
	const row = /<nav class="pages" aria-label="Pages">(.*?)<\/nav>/.exec(page);
	assert.ok(row?.[1], "the page has the row of links");
	return [...row[1].matchAll(ROW_PARTS)].map(({ groups }) => {
		if (groups?.bar !== undefined) {
			return { text: "|" };
		}
		if (groups?.marked !== undefined) {
			return { text: groups.marked };
		}
		return { text: groups?.link ?? "", address: groups?.address };
	});
}

const ALL_PROJECTS: RowLink = { text: "All projects", address: "/" };
const BAR: RowLink = { text: "|" };

// The row of a page of project AP with the marked link, which has no address.
function rowOfAp(marked: string | undefined): RowLink[] {
	const links: RowLink[] = [
		{ text: "Project", address: "/projects/AP" },
		{ text: "Activity", address: "/projects/AP/activity" },
		{ text: "Quality", address: "/projects/AP/totals" },
		{ text: "Worktrees", address: "/projects/AP/worktrees" },
	].map((link) => (link.text === marked ? { text: link.text } : link));
	return [ALL_PROJECTS, BAR, ...links];
}

async function pageOf(portal: Portal, path: string): Promise<string> {
	return (await portal.getPage(path)).text;
}

test("the Projects page has the row with All projects alone, marked", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/");

	assert.deepEqual(rowOf(page), [{ text: "All projects" }]);
});

test("the Projects page of a portal with no project has the row too", async () => {
	const portal = new Portal();

	const page = await pageOf(portal, "/");

	assert.deepEqual(rowOf(page), [{ text: "All projects" }]);
});

test("the Project page marks Project, with a search and without", async () => {
	const portal = await portalWithTwoSessions();

	const plain = await pageOf(portal, "/projects/AP");
	const searched = await pageOf(portal, "/projects/AP?search=task");

	assert.deepEqual(rowOf(plain), rowOfAp("Project"));
	assert.deepEqual(rowOf(searched), rowOfAp("Project"));
});

test("the Activity page marks Activity, whatever its minutes and models", async () => {
	const portal = await portalWithTwoSessions();

	const plain = await pageOf(portal, "/projects/AP/activity");
	const chosen = await pageOf(
		portal,
		"/projects/AP/activity?minutes=60&models=hidden",
	);

	assert.deepEqual(rowOf(plain), rowOfAp("Activity"));
	assert.deepEqual(rowOf(chosen), rowOfAp("Activity"));
});

test("the Quality page marks Quality, whatever its days", async () => {
	const portal = await portalWithTwoSessions();

	const plain = await pageOf(portal, "/projects/AP/totals");
	const week = await pageOf(portal, "/projects/AP/totals?days=7");

	assert.deepEqual(rowOf(plain), rowOfAp("Quality"));
	assert.deepEqual(rowOf(week), rowOfAp("Quality"));
});

test("the Worktrees page marks Worktrees", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP/worktrees");

	assert.deepEqual(rowOf(page), rowOfAp("Worktrees"));
});

test("the page of a work item, a session, a slice, an epic and a retrospective marks none", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/projects/AP/items/AP-1",
		"/projects/AP/sessions/1",
		"/projects/AP/slices/1",
		"/projects/AP/epics/1",
		"/projects/AP/retrospectives/1",
	]) {
		const page = await pageOf(portal, path);

		assert.deepEqual(rowOf(page), rowOfAp(undefined), path);
	}
});

test("the page that says a work item does not exist has the whole row, marking none, in a head of the row alone", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP/items/AP-99");

	assert.deepEqual(rowOf(page), rowOfAp(undefined));
	assert.match(
		page,
		/<header class="page-head"><nav class="pages"[^\n]*<\/nav><\/header>/,
	);
});

test("the pages that say a session, a slice, an epic and a retrospective do not exist have the whole row", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/projects/AP/sessions/99",
		"/projects/AP/slices/99",
		"/projects/AP/epics/99",
		"/projects/AP/retrospectives/99",
		"/projects/AP/sessions/abc",
	]) {
		const page = await pageOf(portal, path);

		assert.deepEqual(rowOf(page), rowOfAp(undefined), path);
	}
});

test("the page that says a project does not exist has All projects alone, marking none", async () => {
	const portal = new Portal();

	for (const path of [
		"/projects/NOPE",
		"/projects/NOPE/activity",
		"/projects/NOPE/totals",
		"/projects/NOPE/worktrees",
		"/projects/NOPE/items/AP-1",
	]) {
		const page = await pageOf(portal, path);

		assert.deepEqual(rowOf(page), [ALL_PROJECTS], path);
	}
});

test("the page that says a period does not exist has the whole row, marking none", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP/totals?days=14");

	assert.deepEqual(rowOf(page), rowOfAp(undefined));
});

test("the row is the first thing in the head of the Projects page and of a page of a project", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/",
		"/projects/AP",
		"/projects/AP/activity",
		"/projects/AP/items/AP-1",
		"/projects/AP/sessions/1",
		"/projects/AP/retrospectives/1",
	]) {
		const page = await pageOf(portal, path);

		assert.match(
			page,
			/<header class="page-head[^"]*">\n?<nav class="pages"/,
			path,
		);
	}
});

test("the Project page's head no longer has the links to Activity, Quality and Worktrees beside its counts", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP");

	assert.doesNotMatch(page, /<div class="links">/);
});

test("the page of a period that is none and the page of a project that does not exist have a head that holds the row alone", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of ["/projects/AP/totals?days=14", "/projects/NOPE"]) {
		const page = await pageOf(portal, path);

		assert.match(
			page,
			/<header class="page-head"><nav class="pages"[^\n]*<\/nav><\/header>/,
			path,
		);
	}
});
