import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	Portal,
	portalWithTwoSessions,
	task,
} from "../api/portal.ts";

const FORM = `<form class="search" method="get" action="/projects/AP">
<input type="search" name="search" value="" aria-label="Search this project" placeholder="Words of a work item, a note or a handoff">
<button type="submit">Search</button>
</form>`;

const TABLE_HEAD =
	'<table class="matches">\n<thead><tr><th>Found</th><th>In</th><th>Line</th></tr></thead>';

async function searchPage(portal: Portal, query: string): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP?search=${query}`);
	return text;
}

// The panel Search, from its heading to its end. Empty when the page has none.
function searchSectionOf(page: string): string {
	const start = page.indexOf("<h2>Search</h2>");
	return start === -1
		? ""
		: page.slice(start, page.indexOf("</section>", start));
}

// The box and its button, in the head.
function formOf(page: string): string {
	const start = page.indexOf('<form class="search"');
	return page.slice(start, page.indexOf("</form>", start) + "</form>".length);
}

function withoutSearch(page: string): string {
	return page
		.replace(`<section class="panel">${searchSectionOf(page)}</section>`, "")
		.replace(formOf(page), "");
}

function rowsOf(section: string): string[] {
	return section.match(/<tr><td>.*<\/td><\/tr>/g) ?? [];
}

async function portalWithZebraItem(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", task("A zebra crossing"));
	return portal;
}

test("with no search the box is in the head and there is no panel Search", async () => {
	const portal = await portalWithTwoSessions();

	const { text } = await portal.getPage("/projects/AP");

	assert.equal(formOf(text), FORM);
	assert.equal(searchSectionOf(text), "");
	assert.match(text, /<\/header>\n\n<div class="two">/);
});

test("with a search the panel Search comes first, before Now", async () => {
	const portal = await portalWithZebraItem();

	const text = await searchPage(portal, "zebra");

	assert.match(
		text,
		/<\/header>\n<section class="panel"><h2>Search<\/h2>[\s\S]*<h2>Now<\/h2>/,
	);
});

for (const query of ["", "+++", "%20%09"]) {
	test(`a search of ${JSON.stringify(query)} is the page without a search`, async () => {
		const portal = await portalWithTwoSessions();
		const plain = await portal.getPage("/projects/AP");

		const page = await portal.getPage(`/projects/AP?search=${query}`);

		assert.equal(page.status, 200);
		assert.equal(page.text, plain.text);
	});
}

test("one work item found by its title has the line for one match and its row", async () => {
	const portal = await portalWithZebraItem();

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(
		section,
		/<h2>Search<\/h2><div class="panel-body">\n<p>1 match for &quot;zebra&quot;\.<\/p>\n/,
	);
	assert.ok(section.includes(TABLE_HEAD));
	assert.deepEqual(rowsOf(section), [
		'<tr><td><a href="/projects/AP/items/AP-1">AP-1</a> <span class="mark violet">task</span> <span class="mark grey">open</span> A zebra crossing</td><td>title</td><td></td></tr>',
	]);
});

test("a work item shows the mark of its status", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	for (const title of ["zebra open", "zebra started", "zebra done"]) {
		await portal.post("/projects/AP/items", task(title));
	}
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const rows = rowsOf(searchSectionOf(await searchPage(portal, "zebra")));

	assert.deepEqual(
		rows.map(
			(row) => row.match(/<span class="mark \w+">(\w+)<\/span> zebra/)?.[1],
		),
		["open", "started", "done"],
	);
});

test("a work item found by its description shows description and the line", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/items", {
		kind: "task",
		title: "Plain",
		description: "Seen: a zebra.",
	});

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(
		rowsOf(section)[0] ?? "",
		/<td>description<\/td><td>Seen: a zebra\.<\/td><\/tr>$/,
	);
});

test("a work item found by a note shows note and the line", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/items/AP-1/note", { text: "Not a quagga." });

	const section = searchSectionOf(await searchPage(portal, "quagga"));

	assert.match(
		rowsOf(section)[0] ?? "",
		/<td>note<\/td><td>Not a quagga\.<\/td><\/tr>$/,
	);
});

for (const where of ["done", "left", "learned"] as const) {
	test(`a handoff found in its ${where} part names its session, its time and the line`, async () => {
		const portal = await portalWithTwoSessions();
		await portal.post("/projects/AP/sessions/1/handoff", {
			...handoffSections(),
			[where]: "- A zebra in AP-1.",
		});

		const section = searchSectionOf(await searchPage(portal, "zebra"));

		assert.deepEqual(rowsOf(section), [
			`<tr><td>handoff of <a href="/projects/AP/sessions/1">session 1</a>, at <span class="time">12:00:00</span></td><td>${where}</td><td>- A zebra in AP-1.</td></tr>`,
		]);
	});
}

test("a handoff of another day has the date before its time", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		done: "A zebra.",
	});
	portal.atMinute(24 * 60);

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(section, /at <span class="time">2026-12-04 12:00:00<\/span>/);
});

test("work items and handoffs together come in the answer's order, with the line for many", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/items", task("Another zebra"));
	await portal.post("/projects/AP/sessions/1/handoff", {
		...handoffSections(),
		done: "A zebra.",
	});

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(section, /<p>3 matches for &quot;zebra&quot;\.<\/p>/);
	assert.deepEqual(
		rowsOf(section).map((row) => row.match(/AP-\d|handoff/)?.[0]),
		["AP-1", "AP-2", "handoff"],
	);
});

async function portalWithZebraItems(count: number): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	for (let number = 1; number <= count; number++) {
		await portal.post("/projects/AP/items", task(`Zebra ${number}`));
	}
	return portal;
}

test("more than 20 matches say how many are shown and how many there are", async () => {
	const portal = await portalWithZebraItems(24);

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(
		section,
		/<p>The first 20 of 24 matches for &quot;zebra&quot;\. Narrow the search to see the others\.<\/p>/,
	);
	assert.equal(rowsOf(section).length, 20);
});

test("exactly 20 matches are all shown, with the line for many", async () => {
	const portal = await portalWithZebraItems(20);

	const section = searchSectionOf(await searchPage(portal, "zebra"));

	assert.match(section, /<p>20 matches for &quot;zebra&quot;\.<\/p>/);
	assert.doesNotMatch(section, /The first/);
});

test("a line that starts with a dash and names an id keeps the dash and links nothing", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/items/AP-1/note", {
		text: "- see AP-1 zebra",
	});

	const section = searchSectionOf(await searchPage(portal, "see"));

	assert.match(rowsOf(section)[0] ?? "", /<td>- see AP-1 zebra<\/td><\/tr>$/);
});

test("a word that only a work item of another project has finds nothing", async () => {
	const portal = await portalWithTwoSessions();

	const own = await portal.getPage("/projects/XY?search=XY");
	assert.equal(rowsOf(searchSectionOf(own.text)).length, 1);

	const section = searchSectionOf(await searchPage(portal, "XY"));

	assert.match(
		section,
		/<div class="panel-body">\n<p class="muted">Nothing found for &quot;XY&quot;\.<\/p>\n<\/div>$/,
	);
});

test("nothing found is a muted line and no table", async () => {
	const portal = await portalWithZebraItem();

	const section = searchSectionOf(await searchPage(portal, "quagga"));

	assert.match(
		section,
		/<p class="muted">Nothing found for &quot;quagga&quot;\.<\/p>/,
	);
	assert.doesNotMatch(section, /<table>/);
});

test("the plus sign of a form is a space, as %20 is", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/items", task("Hand none"));

	const withPlus = await searchPage(portal, "hand+none");
	const withEscape = await searchPage(portal, "hand%20none");

	assert.equal(withPlus, withEscape);
	assert.equal(rowsOf(searchSectionOf(withPlus)).length, 1);
});

test("words in capitals find a line in small letters", async () => {
	const portal = await portalWithZebraItem();

	const section = searchSectionOf(await searchPage(portal, "ZEBRA"));

	assert.equal(rowsOf(section).length, 1);
});

test("the box holds the text as given, and the text and the line are written as text", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/items/AP-1/note", { text: `<b>"x"&` });

	const page = await searchPage(portal, encodeURIComponent(`<b>"x"&`));
	const section = searchSectionOf(page);

	assert.match(formOf(page), /value="&lt;b&gt;&quot;x&quot;&amp;"/);
	assert.match(
		section,
		/1 match for &quot;&lt;b&gt;&quot;x&quot;&amp;&quot;\./,
	);
	assert.match(
		rowsOf(section)[0] ?? "",
		/<td>&lt;b&gt;&quot;x&quot;&amp;<\/td><\/tr>$/,
	);
});

test("a text keeps its spaces, in the box and between the quotes", async () => {
	const portal = await portalWithZebraItem();

	const page = await searchPage(portal, "+zebra+");
	const section = searchSectionOf(page);

	assert.ok(formOf(page).includes('value=" zebra "'));
	assert.ok(section.includes("1 match for &quot; zebra &quot;."));
});

test("a search of a project that does not exist is the page of no such project", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE?search=zebra");

	assert.equal(page.status, 404);
	assert.match(page.text, /<h1>No such project<\/h1>/);
});

test("a search leaves every other section as it is without one", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "A zebra." });
	const plain = await portal.getPage("/projects/AP");

	const searched = await portal.getPage("/projects/AP?search=zebra");

	assert.equal(withoutSearch(searched.text), withoutSearch(plain.text));
});

test("a text with plus, ampersand and hash in one word finds the line that holds it", async () => {
	const portal = await portalWithZebraItem();
	await portal.post("/projects/AP/items", task("Odd a+b&c#d word"));

	const page = await searchPage(portal, "a%2Bb%26c%23d");
	const section = searchSectionOf(page);

	assert.ok(formOf(page).includes('value="a+b&amp;c#d"'));
	assert.match(rowsOf(section)[0] ?? "", /AP-2<\/a>.*Odd a\+b&amp;c#d word/);
});

test("a search from the page adds no event", async () => {
	const portal = await portalWithZebraItem();
	const before = await eventKinds(portal, "AP");

	await searchPage(portal, "zebra");

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});
