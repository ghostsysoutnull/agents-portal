import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

// The two kinds of group, as their addresses and their pages name them.
const KINDS = [
	{ key: "slice", plural: "slices", heading: "Slice" },
	{ key: "epic", plural: "epics", heading: "Epic" },
] as const;

// The portal of portalWithTwoSessions, with the slices 1 to 3 and the epics
// 1 to 3 of AP, each titled by its kind and number, and AP-1 done in slice 1
// and epic 1.
async function portalWithGroups(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const number of [1, 2, 3]) {
		for (const { plural, heading } of KINDS) {
			await portal.post(`/projects/AP/${plural}`, {
				title: `${heading} title ${number}`,
				description: "",
			});
		}
	}
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-1/place", { epic: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	return portal;
}

async function pageOf(portal: Portal, path: string): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
}

// The part of the page from one heading of a section to the next.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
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

for (const { key, plural, heading } of KINDS) {
	const groupOne = `/projects/AP/${plural}/1`;

	test(`the ${heading} page of an archived ${key} has the mark archived, grey`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, {});

		const page = await pageOf(portal, groupOne);

		assert.match(
			page,
			/<div class="subject-state"><span class="mark grey">archived<\/span> /,
		);
	});

	test(`the ${heading} page of an archived ${key} has no earlier and no next link`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, {});

		const page = await pageOf(portal, groupOne);

		assert.match(
			page,
			/<nav class="pager"><span class="step prev off">‹<\/span><details[\s\S]*<\/details><span class="step next off">›<\/span><\/nav>/,
		);
	});

	test(`the pick list of an archived ${key} lists the others, none picked`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, {});

		const page = await pageOf(portal, groupOne);

		assert.deepEqual(
			[...page.matchAll(/<a class="(pick[^"]*)" href="([^"]*)">/g)].map(
				([, lineClass, href]) => [lineClass, href],
			),
			[
				["pick", `/projects/AP/${plural}/2`],
				["pick", `/projects/AP/${plural}/3`],
			],
		);
	});

	test(`the pick list of a ${key} leaves an archived one out`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`/projects/AP/${plural}/3/archive`, {});

		const page = await pageOf(portal, `/projects/AP/${plural}/2`);

		assert.doesNotMatch(page, new RegExp(`href="/projects/AP/${plural}/3"`));
		assert.match(page, /<\/details><span class="step next off">›<\/span>/);
	});

	test(`the history of a ${key} reads archived it and brought it back`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, { session: 1 });
		await portal.post(`${groupOne}/restore`, {});

		const page = await pageOf(portal, groupOne);

		assert.deepEqual(rowsOf(sectionOf(page, "History")).slice(-2), [
			"12:00:00 | session 1 | archived it",
			"12:00:00 | an API caller | brought it back",
		]);
	});

	test(`the feed reads archived ${key} 1 and brought ${key} 1 back, with its title under the pointer and the mark change`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, { session: 1 });
		await portal.post(`${groupOne}/restore`, {});

		const page = await pageOf(portal, "/projects/AP/activity");

		const link = `<a href="/projects/AP/${plural}/1" title="${heading} title 1">${key} 1</a>`;
		assert.ok(
			page.includes(`<span class="mark grey">change</span> archived ${link}`),
		);
		assert.ok(
			page.includes(
				`<span class="mark grey">change</span> brought ${link} back`,
			),
		);
	});

	test(`the Item page writes archived, grey, after the title of the work item's archived ${key}`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, {});

		const page = await pageOf(portal, "/projects/AP/items/AP-1");

		assert.ok(
			page.includes(
				`<a href="/projects/AP/${plural}/1">${key} 1</a>: ${heading} title 1 <span class="mark grey">archived</span>`,
			),
		);
	});

	test(`the Item page writes no archived after a ${key} that is not archived`, async () => {
		const portal = await portalWithGroups();

		const page = await pageOf(portal, "/projects/AP/items/AP-1");

		assert.ok(
			page.includes(
				`<a href="/projects/AP/${plural}/1">${key} 1</a>: ${heading} title 1`,
			),
		);
		assert.doesNotMatch(page, /<span class="mark grey">archived<\/span>/);
	});

	test(`the Project page's ${heading}s leave an archived ${key} out`, async () => {
		const portal = await portalWithGroups();
		await portal.post(`${groupOne}/archive`, {});

		const page = await pageOf(portal, "/projects/AP");

		assert.doesNotMatch(
			sectionOf(page, `${heading}s`),
			new RegExp(`/projects/AP/${plural}/1"`),
		);
	});
}

test("the Project page's Recently done names an archived slice with its title under the pointer", async () => {
	const portal = await portalWithGroups();
	await portal.post("/projects/AP/slices/1/archive", {});

	const page = await pageOf(portal, "/projects/AP");

	assert.match(
		sectionOf(page, "Recently done"),
		/<td><a href="\/projects\/AP\/slices\/1" title="Slice title 1">slice 1<\/a><\/td><\/tr>/,
	);
});

test("the Project page's Open is not put in groups by slice when every slice is archived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/slices", { title: "Gone", description: "" });
	await portal.post("/projects/AP/slices/1/archive", {});

	const page = await pageOf(portal, "/projects/AP");

	assert.doesNotMatch(sectionOf(page, "Open"), /In no slice/);
});
