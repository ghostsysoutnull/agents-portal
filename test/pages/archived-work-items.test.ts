import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions, task } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

async function pageOf(portal: Portal, path: string): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
}

async function archive(portal: Portal, item: string): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/archive`, {});
}

// The part of the page from one heading of a section to the next.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}</h2>`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

// The rows of a section's table, each as it reads without its marks and links.
function rowsOf(section: string): string[] {
	const plain = section
		.replace(/<span class="mark [^"]*">[^<]*<\/span> /g, "")
		.replace(/<\/?a[^>]*>/g, "");
	return bodyRowsOf(plain).map((cells) => cells.join(" | "));
}

// The Project page's head

test("the head of the Project page counts the archived as a fourth figure, in grey, after the three", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-2");

	const page = await pageOf(portal, "/projects/AP");

	assert.match(
		page,
		/<div class="figures mini"><div class="figure grey"><span class="figure-number">1<\/span> open<\/div><div class="figure amber"><span class="figure-number">0<\/span> started<\/div><div class="figure green"><span class="figure-number">0<\/span> done<\/div><div class="figure grey"><span class="figure-number">1<\/span> archived<\/div><\/div>/,
	);
});

test("the head of the Project page names no archived when none is archived", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/projects/AP");

	assert.doesNotMatch(page, /archived/);
});

test("no list of the Project page names an archived work item", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await archive(portal, "AP-1");
	await archive(portal, "AP-2");

	const page = await pageOf(portal, "/projects/AP");

	assert.match(
		page,
		/<td>The third task<\/td><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td>/,
	);
	assert.doesNotMatch(page, /AP-1\b|AP-2\b/);
	assert.match(
		page,
		/<h2>Open<\/h2><div class="panel-body">\n<p class="muted">No work item is open\.<\/p>/,
	);
});

// The Item page

test("the Item page of an archived work item has the status pill archived, in grey, with no symbol", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const page = await pageOf(portal, "/projects/AP/items/AP-1");

	assert.match(
		page,
		/<div class="subject-state"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span> <span class="status-pill s-open">archived<\/span><\/div>/,
	);
});

test("the history of a work item reads archived and brought back, with the mark change", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/archive", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/restore", {});

	const page = await pageOf(portal, "/projects/AP/items/AP-1");

	assert.deepEqual(rowsOf(sectionOf(page, "History")), [
		"12:00:00 | an API caller | created",
		"12:00:00 | session 1 | archived",
		"12:00:00 | an API caller | brought back",
	]);
});

// The feed

test("the feed reads archived and brought back, each naming the work item with its title", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/archive", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/restore", {});

	const page = await pageOf(portal, "/projects/AP/activity");

	assert.deepEqual(rowsOf(sectionOf(page, "Feed")).slice(0, 2), [
		"12:00:00 | an API caller | brought AP-1 (The first task) back",
		"12:00:00 | session 1 | archived AP-1 (The first task)",
	]);
});

test("the feed's lines of an archive and of a bringing back have the mark change, grey", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/restore", {});

	const page = await pageOf(portal, "/projects/AP/activity");

	assert.match(page, /<span class="mark grey">change<\/span> archived /);
	assert.match(page, /<span class="mark grey">change<\/span> brought /);
});
