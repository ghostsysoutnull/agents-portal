import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";

const EPICS = "/projects/AP/epics";
const SLICES = "/projects/AP/slices";

// The portal of portalWithTwoSessions, with the epics 1 and 2 of AP and its
// slice 1.
async function portalWithTwoEpics(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second"]) {
		await portal.post(EPICS, { title: `The ${name} purpose`, description: "" });
	}
	await portal.post(SLICES, { title: "You see the thing", description: "" });
	return portal;
}

async function place(portal: Portal, item: string, placing: object) {
	await portal.post(`/projects/AP/items/${item}/place`, placing);
}

async function page(portal: Portal, path = "/projects/AP"): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
}

// The part of the page from one heading of a section to the next.
function sectionOf(text: string, heading: string): string {
	const start = text.indexOf(`<h2>${heading}`);
	const next = text.indexOf("<h2>", start + 1);
	return text.slice(start, next === -1 ? undefined : next);
}

test("the section Epics comes after Slices and before Started, saying when it has none", async () => {
	const portal = await portalWithTwoSessions();

	const text = await page(portal);

	assert.match(
		text,
		/<h2>Slices<\/h2>[\s\S]*<h2>Epics<\/h2><div class="panel-body">\n<p class="muted">No epics\.<\/p>\n<\/div><\/section>\n<\/div>\n<section class="panel"><h2>Started<\/h2>/,
	);
});

test("the epics are a table: Epic, What it is for, State and Work items", async () => {
	const portal = await portalWithTwoEpics();

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Epics"),
		/<thead><tr><th>Epic<\/th><th>What it is for<\/th><th>State<\/th><th>Work items<\/th><\/tr><\/thead>/,
	);
});

test("each epic is a row in the order of their numbers: linked with its title under the pointer, its title, its state as a mark and how far it is", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 2 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Epics"),
		/<tr><td><a href="\/projects\/AP\/epics\/1" title="The first purpose">epic 1<\/a><\/td><td>The first purpose<\/td><td><span class="mark grey">open<\/span><\/td><td class="progress"><span class="muted">no work items<\/span><\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/epics\/2" title="The second purpose">epic 2<\/a><\/td><td>The second purpose<\/td><td><span class="mark grey">open<\/span><\/td><td class="progress"><span class="meter l1"><span class="meter-fill" style="width:0%"><\/span><span class="pct">0%<\/span><\/span><span class="count-of">0 of 1<\/span>/,
	);
});

test("an epic's bar holds the share of its work items done, its state all done when all are", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Epics"),
		/<td><span class="mark green">all done<\/span><\/td><td class="progress"><span class="meter full l4"><span class="meter-fill" style="width:100%"><\/span><span class="pct">100%<\/span><\/span><span class="count-of">1 of 1<\/span><\/td>/,
	);
});

test("the rows of Started name no epic", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const text = await page(portal);

	assert.doesNotMatch(sectionOf(text, "Started"), /epic/);
});

test("the rows of Open name no epic", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });

	const text = await page(portal);

	assert.doesNotMatch(sectionOf(text, "Open"), /epic/);
});

test("the rows of Recently done name no epic", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const text = await page(portal);

	assert.doesNotMatch(sectionOf(text, "Recently done"), /epic/);
});

test("the Item page names the epic of its work item in its first line, after the slice, linked with no title under the pointer, then its title", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-1", { epic: 2 });

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		text,
		/<span class="where"><a href="\/projects\/AP\/slices\/1">slice 1<\/a>: You see the thing <span class="sep">\/<\/span> <a href="\/projects\/AP\/epics\/2">epic 2<\/a>: The second purpose<\/span>/,
	);
});

test("the Item page of a work item in no epic says so in its first line", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { slice: 1 });

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		text,
		/You see the thing <span class="sep">\/<\/span> in no epic<\/span>/,
	);
});

test("the Item page's history links the epics of a placing", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { epic: 2 });

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		sectionOf(text, "History"),
		/moved it from <a href="\/projects\/AP\/epics\/1" title="The first purpose">epic 1<\/a> to <a href="\/projects\/AP\/epics\/2" title="The second purpose">epic 2<\/a>/,
	);
});

test("the Item page's history links the epic a work item is placed in", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 2 });

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		sectionOf(text, "History"),
		/placed it in <a href="\/projects\/AP\/epics\/2" title="The second purpose">epic 2<\/a>/,
	);
});

test("the Item page's history links the epic a work item is taken out of", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { epic: null });

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		sectionOf(text, "History"),
		/took it out of <a href="\/projects\/AP\/epics\/1" title="The first purpose">epic 1<\/a>/,
	);
});

test("the Slice page's work items have the column Epic, after Status", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { slice: 1 });

	const text = await page(portal, `${SLICES}/1`);

	assert.match(
		sectionOf(text, "Work items"),
		/<th>Status<\/th><th>Epic<\/th><\/tr>/,
	);
});

test("a work item on the Slice page names its epic, linked, with the epic's title under the pointer, or nothing in no epic", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { slice: 1 });
	await place(portal, "AP-2", { slice: 1 });
	await place(portal, "AP-2", { epic: 2 });

	const text = await page(portal, `${SLICES}/1`);

	assert.match(
		sectionOf(text, "Work items"),
		/AP-1<\/a>.*<span class="status-pill s-open"><span class="sym">○<\/span>open<\/span><\/td><td><\/td><\/tr>\n.*AP-2<\/a>.*<span class="status-pill s-open"><span class="sym">○<\/span>open<\/span><\/td><td><a href="\/projects\/AP\/epics\/2" title="The second purpose">epic 2<\/a><\/td><\/tr>/,
	);
});

test("the Activity page links the epics of its feed", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 2 });

	const text = await page(portal, "/projects/AP/activity");

	assert.deepEqual(
		[
			text.includes(
				'created <a href="/projects/AP/epics/1" title="The first purpose">epic 1</a>',
			),
			text.includes(
				'(The first task)</span> in <a href="/projects/AP/epics/2" title="The second purpose">epic 2</a>',
			),
		],
		[true, true],
	);
});

test("the Activity page titles both epics of a move and the epic of a taking out", async () => {
	const portal = await portalWithTwoEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-1", { epic: null });

	const text = await page(portal, "/projects/AP/activity");

	assert.deepEqual(
		[
			text.includes(
				'from <a href="/projects/AP/epics/1" title="The first purpose">epic 1</a> to <a href="/projects/AP/epics/2" title="The second purpose">epic 2</a>',
			),
			text.includes(
				'out of <a href="/projects/AP/epics/2" title="The second purpose">epic 2</a>',
			),
		],
		[true, true],
	);
});

test("the Activity page shows the title an epic has now in the sentence that created it", async () => {
	const portal = await portalWithTwoEpics();
	await portal.post(`${EPICS}/1/edit`, { title: "The renamed purpose" });

	const text = await page(portal, "/projects/AP/activity");

	assert.ok(
		text.includes(
			'created <a href="/projects/AP/epics/1" title="The renamed purpose">epic 1</a>',
		),
	);
});

test("the Activity page escapes an epic's title under the pointer of its sentence", async () => {
	const portal = await portalWithMarkupEpic();

	const text = await page(portal, "/projects/AP/activity");

	assert.ok(
		text.includes(
			`created <a href="/projects/AP/epics/1" title="${ESCAPED}">epic 1</a>`,
		),
	);
});

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

// The portal of portalWithTwoEpics, with epic 1 titled with markup and AP-1
// placed in it and in slice 1.
async function portalWithMarkupEpic(): Promise<Portal> {
	const portal = await portalWithTwoEpics();
	await portal.post(`${EPICS}/1/edit`, { title: MARKUP });
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { slice: 1 });
	return portal;
}

test("an epic's title arrives escaped in the rows of Epics, and under the pointer of its link", async () => {
	const portal = await portalWithMarkupEpic();

	const text = await page(portal);

	assert.deepEqual(
		[
			sectionOf(text, "Epics").includes(`<td>${ESCAPED}</td>`),
			sectionOf(text, "Epics").includes(`title="${ESCAPED}"`),
		],
		[true, true],
	);
});

test("an epic's title arrives escaped in the Item page's first line", async () => {
	const portal = await portalWithMarkupEpic();

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.ok(text.includes(`epic 1</a>: ${ESCAPED}</span>`));
});

test("an epic's title arrives escaped under the pointer of its link on the Slice page", async () => {
	const portal = await portalWithMarkupEpic();

	const text = await page(portal, `${SLICES}/1`);

	assert.ok(sectionOf(text, "Work items").includes(`title="${ESCAPED}"`));
});

test("no page that names an epic lets its title in as markup", async () => {
	const portal = await portalWithMarkupEpic();

	const pages = await Promise.all(
		["/projects/AP", "/projects/AP/items/AP-1", `${SLICES}/1`].map((path) =>
			page(portal, path),
		),
	);

	assert.ok(pages.every((text) => !text.includes(`<script>"x"`)));
});
