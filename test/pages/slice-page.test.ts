import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions, task } from "../api/portal.ts";

const SLICES = "/projects/AP/slices";

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

// The portal of portalWithTwoSessions, with the slices 1 to 3 of AP, created
// by an API caller at noon.
async function portalWithThreeSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second", "third"]) {
		await portal.post(SLICES, {
			title: `You see the ${name} thing`,
			description: "",
		});
	}
	return portal;
}

async function slicePage(portal: Portal, slice = 2): Promise<string> {
	const { text } = await portal.getPage(`${SLICES}/${slice}`);
	return text;
}

// The part of the page from one heading of a section to the next.
function sectionOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

// The sentences of the History section, without their links.
function historySentences(page: string): string[] {
	const history = sectionOf(page, "History").replace(/<\/?(a|span)[^>]*>/g, "");
	return [...history.matchAll(/<td>([^<]*)<\/td><\/tr>/g)].map(
		(row) => row[1] ?? "",
	);
}

test("the Slice page is an HTML page", async () => {
	const portal = await portalWithThreeSlices();

	const page = await portal.getPage(`${SLICES}/2`);

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Slice page is behind the same door as the REST API", async () => {
	const portal = await portalWithThreeSlices();

	const page = await portal.getPage(`${SLICES}/2`, "http://evil.example:4270");

	assert.equal(page.status, 403);
});

test("a slice the project does not have gets a page that says so, linked to the Project page", async () => {
	const portal = await portalWithThreeSlices();

	const page = await portal.getPage(`${SLICES}/9`);

	assert.equal(page.status, 404);
	assert.match(
		page.text,
		/<p><a href="\/projects\/AP">AP<\/a><\/p>[\s\S]*<p>Project AP has no slice 9\.<\/p>/,
	);
});

test("a slice that is not a whole number from 1 gets the page of a slice the project does not have", async () => {
	const portal = await portalWithThreeSlices();

	const page = await portal.getPage(`${SLICES}/two`);

	assert.equal(page.status, 404);
	assert.match(page.text, /Project AP has no slice two\./);
});

test("a slice of a project that does not exist gets a page that says the project is missing", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/slices/1");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("the tab's title is the slice's number and its title", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(page, /<title>Slice 2 You see the second thing<\/title>/);
});

test("the head has the project's name linked to its page and its key, with the control after them", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(
		page,
		/<header class="page-head">\n<nav class="pages"[^\n]*<\/nav>\n<div class="title controlled"><h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span><\/h1><nav class="pager">/,
	);
});

// The slices 1 to 3 in the order 2, 3, 1, which differs from their numbers.
async function portalWithSlicesOutOfOrder(): Promise<Portal> {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/slice-order", { slices: [2, 3, 1] });
	return portal;
}

test("the control's arrows follow the slices' order, with where each leads under the pointer", async () => {
	const portal = await portalWithSlicesOutOfOrder();

	const page = await slicePage(portal, 3);

	assert.match(
		page,
		/<nav class="pager"><a class="step prev" href="\/projects\/AP\/slices\/2" title="Slice 2: You see the second thing">‹<\/a><details[\s\S]*<\/details><a class="step next" href="\/projects\/AP\/slices\/1" title="Slice 1: You see the first thing">›<\/a><\/nav>/,
	);
});

test("the first slice in the order has its arrow to the one before greyed, the last its arrow to the one after", async () => {
	const portal = await portalWithSlicesOutOfOrder();

	const first = await slicePage(portal, 2);
	const last = await slicePage(portal, 1);

	assert.match(
		first,
		/<nav class="pager"><span class="step prev off">‹<\/span><details/,
	);
	assert.match(last, /<\/details><span class="step next off">›<\/span><\/nav>/);
});

test("the control shows the slice's number, and opens a list without a script", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(
		page,
		/<details class="picker"><summary>Slice 2 <span class="caret">▾<\/span><\/summary><div class="pick-list">/,
	);
	assert.doesNotMatch(page, /<script/);
});

test("the list has every slice in the slices' order, linked, with its title, state and share, and marks the slice of the page", async () => {
	const portal = await portalWithSlicesOutOfOrder();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 3 });

	const page = await slicePage(portal, 2);

	assert.deepEqual(
		[...page.matchAll(/<a class="(pick[^"]*)" href="([^"]*)">(.*?)<\/a>/g)].map(
			([, lineClass, href, line]) => [lineClass, href, line],
		),
		[
			[
				"pick current",
				"/projects/AP/slices/2",
				'<span class="pick-num">Slice 2</span><span class="pick-title">You see the second thing</span><span class="mark grey">open</span><span class="muted small">no work items</span>',
			],
			[
				"pick",
				"/projects/AP/slices/3",
				'<span class="pick-num">Slice 3</span><span class="pick-title">You see the third thing</span><span class="mark grey">open</span><span class="meter l1 mini"><span class="meter-fill" style="width:0%"></span><span class="pct">0%</span></span>',
			],
			[
				"pick",
				"/projects/AP/slices/1",
				'<span class="pick-num">Slice 1</span><span class="pick-title">You see the first thing</span><span class="mark grey">open</span><span class="muted small">no work items</span>',
			],
		],
	);
});

test("a slice's title arrives escaped in the list and under the pointer of the arrows", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/1/edit`, { title: MARKUP });

	const page = await slicePage(portal);

	assert.ok(page.includes(`<span class="pick-title">${ESCAPED}</span>`));
	assert.ok(page.includes(`title="Slice 1: ${ESCAPED}"`));
});

test("the head says when the page was loaded, with the pointer's text", async () => {
	const portal = await portalWithThreeSlices();
	portal.atMinute(3);

	const page = await slicePage(portal);

	assert.match(
		page,
		/<div class="freshness asof" title="This page does not update itself\. Reload to see it as it is now\."><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span> <span class="muted small">· reload to see it now<\/span><\/div>/,
	);
});

test("the head no longer has the link above the title", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.doesNotMatch(page, /<p><a href="\/projects\/AP">AP<\/a><\/p>/);
});

test("under the head is the slice's title, then its state, how far it is and the count", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-2/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await slicePage(portal);

	assert.match(
		page,
		/<h2 class="subject-title">You see the second thing<\/h2><div class="subject-state"><span class="mark blue">under way<\/span> <span class="meter l2"><span class="meter-fill" style="width:50%"><\/span><span class="pct">50%<\/span><\/span><span class="count-of">1 of 2 work items done<\/span><\/div>/,
	);
});

test("a slice with no work items has no bar and reads no work items", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(
		page,
		/<div class="subject-state"><span class="mark grey">open<\/span> <span class="count-of">no work items<\/span><\/div>/,
	);
});

test("the panels come in their order, What it is and Work items side by side, then History", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.deepEqual(
		[...page.matchAll(/<section class="panel"><h2>([^<]*)/g)].map(
			(heading) => heading[1],
		),
		["What it is", "Work items", "History"],
	);
	assert.match(
		page,
		/<div class="two slice-columns">\n<section[\s\S]*<\/div>\n<section class="panel"><h2>History/,
	);
});

test("the page is as wide as the Project page", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(page, /<main class="wide">/);
});

test("the description is shown in parts", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, {
		description: "First line.\n\nYou get: a thing.\n\nMore: docs.",
	});

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "What it is"),
		/<p class="first-block">First line\.<\/p>\n<div class="part"><div class="part-label">You get<\/div>\n<p>a thing\.<\/p>\n<\/div>\n<div class="part quiet"><div class="part-label">More<\/div>/,
	);
});

test("a slice with one work item not done reads open as a mark, 0 of 1 work item done", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });

	const page = await slicePage(portal);

	assert.match(
		page,
		/<span class="mark grey">open<\/span> <span class="meter l1">.*<span class="count-of">0 of 1 work item done<\/span>/,
	);
});

test("a slice with work started reads under way as a mark, with how many of them are done", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-2/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await slicePage(portal);

	assert.match(
		page,
		/<span class="mark blue">under way<\/span> <span class="meter l2">.*<span class="count-of">1 of 2 work items done<\/span>/,
	);
});

test("a slice whose work items are all done reads to be checked as a mark", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await slicePage(portal);

	assert.match(
		page,
		/<span class="mark amber">to be checked<\/span> <span class="meter full l4">.*<span class="count-of">1 of 1 work item done<\/span>/,
	);
});

test("the sections come in their order, Work items saying when it has none", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(
		page,
		/<h2>Work items<\/h2><div class="panel-body">\n<p class="muted">No work items\.<\/p>[\s\S]*<h2>History<\/h2>/,
	);
});

test("Work items has how many are done after its title", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-2/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await slicePage(portal);

	assert.ok(
		page.includes('<h2>Work items <span class="count">1 of 2 done</span></h2>'),
	);
});

test("the work items are listed in the order of their numbers, each linked, with kind, title and status, the kind and the status as pills and each row a strip", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-2/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "Work items"),
		/<tr class="row-open"><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The first task<\/td><td class="status-cell"><span class="status-pill s-open"><span class="sym">○<\/span>open<\/span><\/td><td><\/td><\/tr>\n<tr class="row-started"><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The second task<\/td><td class="status-cell"><span class="status-pill s-started"><span class="sym">◐<\/span>started<\/span><\/td><td><\/td><\/tr>/,
	);
});

test("the history has the time, who and what happened, oldest first", async () => {
	const portal = await portalWithThreeSlices();
	portal.atMinute(5);
	await portal.post(`${SLICES}/2/edit`, { title: "New", session: 1 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<tr><td class="time">12:00:00<\/td><td>an API caller<\/td><td>created the slice<\/td><\/tr>\n<tr><td class="time">12:05:00<\/td><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td>changed the title to "New"<\/td><\/tr>/,
	);
});

test("the history table of the slice page has no class", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(sectionOf(page, "History"), /<table>\n<thead>/);
});

test("the history names what an edit changed, leaving the slice out", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, { description: "Why." });
	await portal.post(`${SLICES}/2/edit`, { title: "New", description: "" });

	const page = await slicePage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"changed the description",
		'changed the title to "New" and the description',
	]);
});

test("the history calls the slice it in each placing that names it", async () => {
	const portal = await portalWithThreeSlices();
	const place = (item: string, slice: number | null) =>
		portal.post(`/projects/AP/items/${item}/place`, { slice });
	await place("AP-1", 2);
	await place("AP-2", 1);
	await place("AP-2", 2);
	await place("AP-1", 3);
	await place("AP-2", null);

	const page = await slicePage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"placed AP-1 in it",
		"moved AP-2 into it from slice 1",
		"moved AP-1 out of it to slice 3",
		"took AP-2 out of it",
	]);
});

test("in the history a work item links to its Item page and another slice to its Slice page", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<td>moved <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span> into it from <a href="\/projects\/AP\/slices\/1" title="You see the first thing">slice 1<\/a><\/td>/,
	);
});

test("in the history the other slice of a move out has its title under the pointer, escaped", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/3/edit`, { title: MARKUP });
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/place", { slice: 3 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		new RegExp(
			`out of it to <a href="/projects/AP/slices/3" title="${ESCAPED}">slice 3</a>`,
		),
	);
});

test("the slice the page is about is not linked in its own history", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items", { ...task("Placed"), slice: 2 });

	const page = await slicePage(portal);

	assert.doesNotMatch(
		sectionOf(page, "History"),
		/href="\/projects\/AP\/slices\/2"/,
	);
});

test("a slice's title arrives escaped in the head and in the tab's title", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, { title: MARKUP });

	const page = await slicePage(portal);

	assert.deepEqual(
		[
			page.includes(`<title>Slice 2 ${ESCAPED}</title>`),
			page.includes(`<h2 class="subject-title">${ESCAPED}</h2>`),
			page.includes(`<script>"x"`),
		],
		[true, true, false],
	);
});

test("a slice's description arrives escaped", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, { description: MARKUP });

	const page = await slicePage(portal);

	assert.ok(page.includes(`<p class="first-block">${ESCAPED}</p>`));
});

test("a slice's number that is markup gets the page of an unknown slice, escaped", async () => {
	const portal = await portalWithThreeSlices();

	const page = await portal.getPage(`${SLICES}/%3Cb%3E`);

	assert.deepEqual(
		[
			page.status,
			page.text.includes("Project AP has no slice &lt;b&gt;."),
			page.text.includes("<b>"),
		],
		[404, true, false],
	);
});

test("a work item named in the history is followed by its title, muted, in brackets", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		/placed <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span> in it/,
	);
});

test("a work item named in the history that is no longer in the slice has its id alone", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/items/AP-1/place", { slice: 3 });

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		/moved <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> out of it to/,
	);
});

test("an edit of the title names the new title, with the description when both changed", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, { title: "New one" });
	await portal.post(`${SLICES}/2/edit`, {
		title: "Newer",
		description: "Why.",
	});
	await portal.post(`${SLICES}/2/edit`, { description: "Only." });

	const page = await slicePage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		'changed the title to "New one"',
		'changed the title to "Newer" and the description',
		"changed the description",
	]);
});

test("a line of another day than the page's has its date before the time", async () => {
	const portal = await portalWithThreeSlices();
	portal.atMinute(60 * 24);

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<td class="time">2026-\d\d-\d\d 12:00:00<\/td>/,
	);
});

test("a slice's description shows Done when as a label, and its list as a list", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, {
		description: "First line.\n\nDone when:\n- One.\n- Two.",
	});

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "What it is"),
		/<div class="part"><div class="part-label">Done when<\/div>\n[\s\S]*<li>One\.<\/li>/,
	);
});

test("an empty description reads No description.", async () => {
	const portal = await portalWithThreeSlices();

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "What it is"),
		/<p class="muted">No description\.<\/p>/,
	);
});

test("a slice's description shows Left out as a label", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/2/edit`, {
		description: "First line.\n\nLeft out: the rest.",
	});

	const page = await slicePage(portal);

	assert.match(
		sectionOf(page, "What it is"),
		/<div class="part-label">Left out<\/div>\n<p>the rest\.<\/p>/,
	);
});
