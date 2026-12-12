import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";

type RowLink = { readonly text: string; readonly address?: string };

const ROW_PARTS =
	/<a href="(?<address>[^"]*)">(?<link>[^<]*)<\/a>|<span class="here" aria-current="page">(?<marked>[^<]*)<\/span>|(?<bar><span class="bar"><\/span>)/g;

// The link every row ends with: the public site, in a new tab.
const ABOUT =
	'<a class="about" href="https://ghostsysoutnull.github.io/agents-portal/" target="_blank" rel="noopener">About ↗</a>';

// The row of a page before About, which it checks is the row's last link: each
// link with its address, the marked one with none.
function rowOf(page: string): RowLink[] {
	const row = /<nav class="pages" aria-label="Pages">(.*?)<\/nav>/.exec(page);
	assert.ok(row?.[1], "the page has the row of links");
	assert.ok(row[1].endsWith(ABOUT), "the row ends with About");
	const before = row[1].slice(0, -ABOUT.length);
	return [...before.matchAll(ROW_PARTS)].map(({ groups }) => {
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
const ALL_ACTIVITY: RowLink = {
	text: "Activity of all projects",
	address: "/activity",
};
const BAR: RowLink = { text: "|" };
const PAGES_AND_API: RowLink = { text: "Pages and API", address: "/api" };
const HELP: RowLink = { text: "Help", address: "/help" };

// The row of a page of no project.
const ROW_OF_NO_PROJECT = [ALL_PROJECTS, ALL_ACTIVITY, PAGES_AND_API, HELP];

// The row of a page of project AP with the marked link, which has no address.
function rowOfAp(marked: string | undefined): RowLink[] {
	const links: RowLink[] = [
		{ text: "Project", address: "/projects/AP" },
		{ text: "Activity", address: "/projects/AP/activity" },
		{ text: "Quality", address: "/projects/AP/totals" },
		{ text: "Worktrees", address: "/projects/AP/worktrees" },
	].map((link) => (link.text === marked ? { text: link.text } : link));
	return [
		ALL_PROJECTS,
		ALL_ACTIVITY,
		BAR,
		...links,
		{ text: "Pages and API", address: "/api?project=AP" },
		HELP,
	];
}

async function pageOf(portal: Portal, path: string): Promise<string> {
	return (await portal.getPage(path)).text;
}

test("the Projects page has the row with All projects, marked, and Pages and API", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/");

	assert.deepEqual(rowOf(page), [
		{ text: "All projects" },
		ALL_ACTIVITY,
		PAGES_AND_API,
		HELP,
	]);
});

test("the Projects page of a portal with no project has the row too", async () => {
	const portal = new Portal();

	const page = await pageOf(portal, "/");

	assert.deepEqual(rowOf(page), [
		{ text: "All projects" },
		ALL_ACTIVITY,
		PAGES_AND_API,
		HELP,
	]);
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

test("the Sessions page marks none, and the row has no link to it", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP/sessions");

	assert.deepEqual(rowOf(page), rowOfAp(undefined));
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

test("the page that says a project does not exist has All projects and Pages and API, marking none", async () => {
	const portal = new Portal();

	for (const path of [
		"/projects/NOPE",
		"/projects/NOPE/activity",
		"/projects/NOPE/totals",
		"/projects/NOPE/worktrees",
		"/projects/NOPE/items/AP-1",
	]) {
		const page = await pageOf(portal, path);

		assert.deepEqual(rowOf(page), ROW_OF_NO_PROJECT, path);
	}
});

test("the page of pages and API marks Pages and API, with no project and with the key of a project", async () => {
	const portal = await portalWithTwoSessions();

	const plain = await pageOf(portal, "/api");
	const chosen = await pageOf(portal, "/api?project=AP");

	assert.deepEqual(rowOf(plain), [
		ALL_PROJECTS,
		ALL_ACTIVITY,
		{ text: "Pages and API" },
		HELP,
	]);
	assert.deepEqual(rowOf(chosen), [
		ALL_PROJECTS,
		ALL_ACTIVITY,
		{ text: "Pages and API" },
		HELP,
	]);
});

test("the page of pages and API of a portal with no project marks Pages and API", async () => {
	const portal = new Portal();

	const page = await pageOf(portal, "/api");

	assert.deepEqual(rowOf(page), [
		ALL_PROJECTS,
		ALL_ACTIVITY,
		{ text: "Pages and API" },
		HELP,
	]);
});

test("the page of pages and API for a key no project has has All projects and Pages and API, marking none", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api?project=ZZ");

	assert.deepEqual(rowOf(page), ROW_OF_NO_PROJECT);
});

test("Pages and API, Help and then About are the last things in the row, which the styles put at its right end, each as a link and as the marked page", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of ["/projects/AP", "/", "/api", "/help/new-project"]) {
		const page = await pageOf(portal, path);

		assert.match(
			page,
			/>Pages and API<\/(a|span)><(a href="\/help"|span class="here" aria-current="page")>Help<\/(a|span)><a class="about"[^>]*>About ↗<\/a><\/nav>/,
			path,
		);
		assert.match(
			page,
			/nav\.pages > :nth-last-child\(3\) \{ margin-left:auto; \}/,
			path,
		);
	}
});

test("the page that says a period does not exist has the whole row, marking none", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP/totals?days=14");

	assert.deepEqual(rowOf(page), rowOfAp(undefined));
});

test("the row is the first thing in the head of the Projects page, of the page of pages and API and of a page of a project", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/",
		"/projects/AP",
		"/projects/AP/activity",
		"/projects/AP/items/AP-1",
		"/projects/AP/sessions/1",
		"/projects/AP/retrospectives/1",
		"/api",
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

test("the page of a period that is none and the pages that say a project does not exist have a head that holds the row alone", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/projects/AP/totals?days=14",
		"/projects/NOPE",
		"/api?project=ZZ",
	]) {
		const page = await pageOf(portal, path);

		assert.match(
			page,
			/<header class="page-head"><nav class="pages"[^\n]*<\/nav><\/header>/,
			path,
		);
	}
});

test("the Activity page of all projects marks Activity of all projects, whatever its minutes and models", async () => {
	const portal = await portalWithTwoSessions();

	const plain = await pageOf(portal, "/activity");
	const chosen = await pageOf(portal, "/activity?minutes=10&models=hidden");

	const expected = [
		ALL_PROJECTS,
		{ text: "Activity of all projects" },
		PAGES_AND_API,
		HELP,
	];
	assert.deepEqual(rowOf(plain), expected);
	assert.deepEqual(rowOf(chosen), expected);
});
