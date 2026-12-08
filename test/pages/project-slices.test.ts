import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions, task } from "../api/portal.ts";

const SLICES = "/projects/AP/slices";

// The portal of portalWithTwoSessions, with the slices 1 and 2 of AP and the
// open task AP-3 besides AP-1 and AP-2.
async function portalWithTwoSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	for (const name of ["first", "second"]) {
		await portal.post(SLICES, {
			title: `You see the ${name} thing`,
			description: "",
		});
	}
	return portal;
}

async function place(portal: Portal, item: string, slice: number) {
	await portal.post(`/projects/AP/items/${item}/place`, { slice });
}

async function page(portal: Portal, path = "/projects/AP"): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
}

// The part of the page from one heading of a section to the next.
function sectionOf(text: string, heading: string): string {
	const start = text.indexOf(`<h2>${heading}</h2>`);
	const next = text.indexOf("<h2>", start + 1);
	return text.slice(start, next === -1 ? undefined : next);
}

test("the section Slices comes after Last handoff and before Epics", async () => {
	const portal = await portalWithTwoSessions();

	const text = await page(portal);

	assert.match(
		text,
		/<h2>Last handoff<\/h2>[\s\S]*<h2>Slices<\/h2><div class="panel-body">\n<p class="muted">No slices\.<\/p>\n<\/div><\/section>\n<section class="panel"><h2>Epics<\/h2>/,
	);
});

test("each slice is a row in their order: linked, its title, its state as a mark and how far it is", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 1);
	await portal.post("/projects/AP/slice-order", { slices: [2, 1] });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Slices"),
		/<tr><td><a href="\/projects\/AP\/slices\/2" title="You see the second thing">slice 2<\/a><\/td><td>You see the second thing<\/td><td><span class="mark grey">open<\/span><\/td><td class="progress"><span class="muted">no work items<\/span><\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/slices\/1" title="You see the first thing">slice 1<\/a><\/td><td>You see the first thing<\/td><td><span class="mark grey">open<\/span><\/td><td class="progress"><span class="meter l1"><span class="meter-fill" style="width:0%"><\/span><span class="pct">0%<\/span><\/span><span class="count-of">0 of 1<\/span>/,
	);
});

test("a slice's bar holds the share of its work items done", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 1);
	await place(portal, "AP-2", 1);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Slices"),
		/<td><span class="mark blue">under way<\/span><\/td><td class="progress"><span class="meter l2"><span class="meter-fill" style="width:50%"><\/span><span class="pct">50%<\/span><\/span><span class="count-of">1 of 2<\/span><\/td>/,
	);
});

test("a started work item in a slice has its slice in its row, linked, with the slice's title under the pointer", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 2);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Started"),
		/<td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><a href="\/projects\/AP\/slices\/2" title="You see the second thing">slice 2<\/a><\/td><\/tr>/,
	);
});

test("a recently done work item in a slice has its slice in its row, with the slice's title under the pointer", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 2);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Recently done"),
		/<td class="time">12:00:00<\/td><td><a href="\/projects\/AP\/slices\/2" title="You see the second thing">slice 2<\/a><\/td><\/tr>/,
	);
});

test("a work item in no slice has its slice cell empty", async () => {
	const portal = await portalWithTwoSlices();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Started"),
		/<td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td><\/td><\/tr>/,
	);
});

test("the open work is grouped under its slices in their order, then the work items in no slice", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-3", 1);
	await place(portal, "AP-1", 2);
	await portal.post("/projects/AP/slice-order", { slices: [2, 1] });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Open"),
		/<tbody><tr class="group"><td colspan="3"><a href="\/projects\/AP\/slices\/2">Slice 2<\/a>: You see the second thing<\/td><\/tr>\n<tr>.*AP-1[^\n]*\n<tr class="group"><td colspan="3"><a href="\/projects\/AP\/slices\/1">Slice 1<\/a>: You see the first thing<\/td><\/tr>\n<tr>.*AP-3[^\n]*\n<tr class="group"><td colspan="3">In no slice: 1 work item<\/td><\/tr>\n<tr>.*AP-2/,
	);
});

test("inside a group the work items keep their order", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-3", 1);
	await place(portal, "AP-1", 1);

	const text = await page(portal);

	assert.match(sectionOf(text, "Open"), /Slice 1[\s\S]*AP-1[\s\S]*AP-3/);
});

test("inside a group the work items are in the order set, and one put first is the first of its group alone", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 1);
	await place(portal, "AP-3", 1);
	await portal.post("/projects/AP/order", { items: ["AP-2", "AP-3"] });

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Open"),
		/Slice 1<\/a>[^\n]*\n<tr>.*AP-3[^\n]*\n<tr>.*AP-1[^\n]*\n<tr class="group"><td colspan="3">In no slice: 1 work item<\/td><\/tr>\n<tr>.*AP-2/,
	);
});

test("the open work items in no slice are counted in their heading", async () => {
	const portal = await portalWithTwoSlices();

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Open"),
		/<td colspan="3">In no slice: 3 work items<\/td>/,
	);
});

test("a slice with no open work item has no group", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 2);

	const text = await page(portal);

	assert.doesNotMatch(sectionOf(text, "Open"), /Slice 1/);
});

test("with every open work item in a slice, there is no group of those in no slice", async () => {
	const portal = await portalWithTwoSlices();
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		await place(portal, item, 1);
	}

	const text = await page(portal);

	assert.doesNotMatch(sectionOf(text, "Open"), /In no slice/);
});

test("with no open work item, a project with slices says so in one line", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(SLICES, { title: "You see a thing", description: "" });
	for (const item of ["AP-1", "AP-2"]) {
		await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
	}

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Open"),
		/^<h2>Open<\/h2><div class="panel-body">\n<p class="muted">No work item is open\.<\/p>/,
	);
});

test("in a project with no slices the open work is one table with no group row", async () => {
	const portal = await portalWithTwoSessions();

	const text = await page(portal);

	assert.match(
		sectionOf(text, "Open"),
		/^<h2>Open<\/h2><div class="panel-body">\n<table>(?:(?!class="group")[\s\S])*<\/table>/,
	);
});

test("the Item page names the slice of its work item in its first line, after the project, linked, with its title", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 2);

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		text,
		/<span class="where"><a href="\/projects\/AP\/slices\/2">slice 2<\/a>: You see the second thing <span class="sep">\/<\/span> in no epic<\/span>/,
	);
	assert.doesNotMatch(text, /In slice/);
});

test("the Item page of a work item in no slice says so in its first line", async () => {
	const portal = await portalWithTwoSlices();

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.match(
		text,
		/<span class="where">in no slice <span class="sep">\/<\/span> in no epic<\/span>/,
	);
	assert.doesNotMatch(text, /In no slice\./);
});

test("the Activity page links the slices of its feed", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 2);

	const text = await page(portal, "/projects/AP/activity");

	assert.match(
		text,
		/placed <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span> in <a href="\/projects\/AP\/slices\/2" title="You see the second thing">slice 2<\/a>/,
	);
});

test("the Activity page titles the slice of a creation", async () => {
	const portal = await portalWithTwoSlices();

	const text = await page(portal, "/projects/AP/activity");

	assert.ok(
		text.includes(
			'created <a href="/projects/AP/slices/1" title="You see the first thing">slice 1</a>',
		),
	);
});

test("the Activity page titles both slices of a move and the slice of a taking out", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 1);
	await place(portal, "AP-1", 2);
	await portal.post("/projects/AP/items/AP-1/place", { slice: null });

	const text = await page(portal, "/projects/AP/activity");

	assert.deepEqual(
		[
			text.includes(
				'from <a href="/projects/AP/slices/1" title="You see the first thing">slice 1</a> to <a href="/projects/AP/slices/2" title="You see the second thing">slice 2</a>',
			),
			text.includes(
				'out of <a href="/projects/AP/slices/2" title="You see the second thing">slice 2</a>',
			),
		],
		[true, true],
	);
});

test("the Item page's history titles a slice under the pointer of its link", async () => {
	const portal = await portalWithTwoSlices();
	await place(portal, "AP-1", 1);
	await place(portal, "AP-1", 2);

	const { text } = await portal.getPage("/projects/AP/items/AP-1");

	assert.ok(
		sectionOf(text, "History").includes(
			'moved it from <a href="/projects/AP/slices/1" title="You see the first thing">slice 1</a> to <a href="/projects/AP/slices/2" title="You see the second thing">slice 2</a>',
		),
	);
});

test("the Activity page shows the title a slice has now in the sentence that edited it", async () => {
	const portal = await portalWithTwoSlices();
	await portal.post(`${SLICES}/1/edit`, { description: "Changed." });
	await portal.post(`${SLICES}/1/edit`, { title: "You see more" });

	const text = await page(portal, "/projects/AP/activity");

	assert.ok(
		text.includes(
			'changed the title of <a href="/projects/AP/slices/1" title="You see more">slice 1</a>',
		),
	);
});

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

// The portal of portalWithTwoSlices, with slice 1 titled with markup and AP-1
// placed in it.
async function portalWithMarkupSlice(): Promise<Portal> {
	const portal = await portalWithTwoSlices();
	await portal.post(`${SLICES}/1/edit`, { title: MARKUP });
	await place(portal, "AP-1", 1);
	return portal;
}

test("the Activity page escapes a slice's title under the pointer of its sentence", async () => {
	const portal = await portalWithMarkupSlice();

	const text = await page(portal, "/projects/AP/activity");

	assert.ok(
		text.includes(
			`in <a href="/projects/AP/slices/1" title="${ESCAPED}">slice 1</a>`,
		),
	);
});

test("a slice's title arrives escaped in the rows of Slices", async () => {
	const portal = await portalWithMarkupSlice();

	const text = await page(portal);

	assert.ok(sectionOf(text, "Slices").includes(`<td>${ESCAPED}</td>`));
});

test("a slice's title arrives escaped under the pointer of a link to it in a row", async () => {
	const portal = await portalWithMarkupSlice();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const text = await page(portal);

	assert.ok(sectionOf(text, "Started").includes(`title="${ESCAPED}"`));
});

test("a slice's title arrives escaped in the heading of its group of open work", async () => {
	const portal = await portalWithMarkupSlice();

	const text = await page(portal);

	assert.ok(sectionOf(text, "Open").includes(`Slice 1</a>: ${ESCAPED}</td>`));
});

test("a slice's title arrives escaped in the Item page's slice line", async () => {
	const portal = await portalWithMarkupSlice();

	const text = await page(portal, "/projects/AP/items/AP-1");

	assert.ok(text.includes(`slice 1</a>: ${ESCAPED} <span class="sep">`));
});

test("no page that names a slice lets its title in as markup", async () => {
	const portal = await portalWithMarkupSlice();

	const pages = await Promise.all(
		["/projects/AP", "/projects/AP/items/AP-1"].map((path) =>
			page(portal, path),
		),
	);

	assert.ok(pages.every((text) => !text.includes(`<script>"x"`)));
});
