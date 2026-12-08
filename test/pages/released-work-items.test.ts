import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

async function pageOf(portal: Portal, path: string): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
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

// The portal of portalWithTwoSessions, with AP-1 claimed by session 1 and
// then released by session 2.
async function portalWithClaimReleased(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/release", { session: 2 });
	return portal;
}

test("the feed reads released, naming the work item with its title", async () => {
	const portal = await portalWithClaimReleased();

	const page = await pageOf(portal, "/projects/AP/activity");

	assert.equal(
		rowsOf(sectionOf(page, "Feed"))[0],
		"12:00:00 | session 2 | released AP-1 (The first task)",
	);
});

test("the feed's line of a release has the mark change, grey", async () => {
	const portal = await portalWithClaimReleased();

	const page = await pageOf(portal, "/projects/AP/activity");

	assert.match(page, /<span class="mark grey">change<\/span> released /);
});

test("the history of a work item reads released", async () => {
	const portal = await portalWithClaimReleased();

	const page = await pageOf(portal, "/projects/AP/items/AP-1");

	assert.deepEqual(rowsOf(sectionOf(page, "History")), [
		"12:00:00 | an API caller | created",
		"12:00:00 | session 1 | claimed",
		"12:00:00 | session 2 | released",
	]);
});
