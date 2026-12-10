import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions, task } from "../api/portal.ts";

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

const EPICS = "/projects/AP/epics";
const SLICES = "/projects/AP/slices";

// The portal of portalWithTwoSessions, with the epics 1 to 3 of AP and its
// slice 1, created by an API caller at noon.
async function portalWithThreeEpics(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second", "third"]) {
		await portal.post(EPICS, { title: `The ${name} purpose`, description: "" });
	}
	await portal.post(SLICES, { title: "You see the thing", description: "" });
	return portal;
}

async function place(portal: Portal, item: string, placing: object) {
	await portal.post(`/projects/AP/items/${item}/place`, placing);
}

async function epicPage(portal: Portal, epic = 2): Promise<string> {
	const { text } = await portal.getPage(`${EPICS}/${epic}`);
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

test("the Epic page is an HTML page", async () => {
	const portal = await portalWithThreeEpics();

	const page = await portal.getPage(`${EPICS}/2`);

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Epic page is behind the same door as the REST API", async () => {
	const portal = await portalWithThreeEpics();

	const page = await portal.getPage(`${EPICS}/2`, "http://evil.example:4270");

	assert.equal(page.status, 403);
});

test("the Epic page does not update itself", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.doesNotMatch(page, /<script/);
});

test("an epic the project does not have gets a page that says so, linked to the Project page", async () => {
	const portal = await portalWithThreeEpics();

	const page = await portal.getPage(`${EPICS}/9`);

	assert.equal(page.status, 404);
	assert.match(
		page.text,
		/<title>No such epic<\/title>[\s\S]*<p><a href="\/projects\/AP">AP<\/a><\/p>\n<h1>No such epic<\/h1>\n<p>Project AP has no epic 9\.<\/p>/,
	);
});

for (const number of ["two", "0", "01", "1.5"]) {
	test(`an epic "${number}", not a whole number from 1, gets the page of an epic the project does not have, its number as the address has it`, async () => {
		const portal = await portalWithThreeEpics();

		const page = await portal.getPage(`${EPICS}/${number}`);

		assert.equal(page.status, 404);
		assert.ok(page.text.includes(`<p>Project AP has no epic ${number}.</p>`));
	});
}

test("an epic of a project that does not exist gets a page that says the project is missing", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/epics/1");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("the tab's title is the epic's number and its title", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(page, /<title>Epic 2 The second purpose<\/title>/);
});

test("the head has the project's name linked to its page and its key, with no words of where the page is", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<header class="page-head">\n<nav class="pages"[^\n]*<\/nav>\n<div class="title controlled"><h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span><\/h1><nav class="pager">/,
	);
});

test("the head says when the page was loaded", async () => {
	const portal = await portalWithThreeEpics();
	portal.atMinute(3);

	const page = await epicPage(portal);

	assert.match(
		page,
		/<div class="freshness asof" [^>]*><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span>/,
	);
});

test("the control's arrows lead to the epic before and the epic after, with where each leads under the pointer", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<nav class="pager"><a class="step prev" href="\/projects\/AP\/epics\/1" title="Epic 1: The first purpose">‹<\/a><details[\s\S]*<\/details><a class="step next" href="\/projects\/AP\/epics\/3" title="Epic 3: The third purpose">›<\/a><\/nav>/,
	);
});

test("the first epic's arrow to the one before is greyed and leads nowhere", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal, 1);

	assert.match(
		page,
		/<nav class="pager"><span class="step prev off">‹<\/span><details/,
	);
	assert.match(page, /<a class="step next" href="\/projects\/AP\/epics\/2"/);
});

test("the last epic's arrow to the one after is greyed and leads nowhere", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal, 3);

	assert.match(page, /<\/details><span class="step next off">›<\/span><\/nav>/);
	assert.match(page, /<a class="step prev" href="\/projects\/AP\/epics\/2"/);
});

test("the only epic has both arrows greyed", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(EPICS, { title: "Alone", description: "" });

	const page = await epicPage(portal, 1);

	assert.match(
		page,
		/<nav class="pager"><span class="step prev off">‹<\/span><details[\s\S]*<\/details><span class="step next off">›<\/span><\/nav>/,
	);
});

test("the control shows the epic's number, and opens a list without a script", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<details class="picker"><summary>Epic 2 <span class="caret">▾<\/span><\/summary><div class="pick-list">/,
	);
	assert.doesNotMatch(page, /<script/);
});

test("the list has every epic in the order of their numbers, linked, with its title, its state and its share, and marks the epic of the page", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-2", { epic: 3 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.deepEqual(
		[...page.matchAll(/<a class="(pick[^"]*)" href="([^"]*)">(.*?)<\/a>/g)].map(
			([, lineClass, href, line]) => [lineClass, href, line],
		),
		[
			[
				"pick",
				"/projects/AP/epics/1",
				'<span class="pick-num">Epic 1</span><span class="pick-title">The first purpose</span><span class="mark grey">open</span><span class="meter l1 mini"><span class="meter-fill" style="width:0%"></span><span class="pct">0%</span></span>',
			],
			[
				"pick current",
				"/projects/AP/epics/2",
				'<span class="pick-num">Epic 2</span><span class="pick-title">The second purpose</span><span class="mark grey">open</span><span class="muted small">no work items</span>',
			],
			[
				"pick",
				"/projects/AP/epics/3",
				'<span class="pick-num">Epic 3</span><span class="pick-title">The third purpose</span><span class="mark green">all done</span><span class="meter full l4 mini"><span class="meter-fill" style="width:100%"></span><span class="pct">100%</span></span>',
			],
		],
	);
});

test("an epic's title arrives escaped in the list and under the pointer of the arrows", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/1/edit`, { title: MARKUP });

	const page = await epicPage(portal);

	assert.ok(page.includes(`<span class="pick-title">${ESCAPED}</span>`));
	assert.ok(page.includes(`title="Epic 1: ${ESCAPED}"`));
});

test("under the head is the epic's title, then its state, how far it is and the count", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		page,
		/<h2 class="subject-title">The second purpose<\/h2><div class="subject-state"><span class="mark blue">under way<\/span> <span class="meter l2"><span class="meter-fill" style="width:50%"><\/span><span class="pct">50%<\/span><\/span><span class="count-of">1 of 2 work items done<\/span><\/div>/,
	);
});

test("an epic with no work items has no bar and reads no work items", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<div class="subject-state"><span class="mark grey">open<\/span> <span class="count-of">no work items<\/span><\/div>/,
	);
});

test("an epic whose work items are all done reads all done as a green mark", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		page,
		/<span class="mark green">all done<\/span> <span class="meter full l4">.*<span class="count-of">1 of 1 work item done<\/span>/,
	);
});

test("the panels come in their order, What it is for and Work items side by side, then History, on a wide page", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.deepEqual(
		[...page.matchAll(/<section class="panel"><h2>([^<]*)/g)].map(
			(heading) => heading[1],
		),
		["What it is for", "Work items", "History"],
	);
	assert.match(
		page,
		/<main class="wide">[\s\S]*<div class="two epic-columns">/,
	);
});

test("the description is shown in parts, with Goals as a list", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, {
		description:
			"First line.\n\nYou get: a thing.\n\nGoals:\n- One goal.\n- Another goal.\n\nMore: docs.",
	});

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "What it is for"),
		/<p class="first-block">First line\.<\/p>\n<div class="part"><div class="part-label">You get<\/div>\n<p>a thing\.<\/p>\n<\/div>\n<div class="part"><div class="part-label">Goals<\/div>\n<ul><li>One goal\.<\/li>\n<li>Another goal\.<\/li>\n<\/ul>\n<\/div>\n<div class="part quiet"><div class="part-label">More<\/div>/,
	);
});

test("a label of a slice's description is no label in an epic's", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, {
		description: "First line.\n\nDone when: it is.",
	});

	const page = await epicPage(portal);

	assert.doesNotMatch(page, /part-label">Done when/);
});

test("an empty description says so", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.ok(
		sectionOf(page, "What it is for").includes(
			'<p class="muted">No description.</p>',
		),
	);
});

test("Work items says when it has none", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<h2>Work items<\/h2><div class="panel-body">\n<p class="muted">No work items\.<\/p>[\s\S]*<h2>History<\/h2>/,
	);
});

test("Work items has how many are done after its title", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.ok(
		page.includes('<h2>Work items <span class="count">1 of 2 done</span></h2>'),
	);
});

test("the work items are a table: Work item, Kind, Title, Status and Slice", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "Work items"),
		/<thead><tr><th>Work item<\/th><th>Kind<\/th><th>Title<\/th><th>Status<\/th><th>Slice<\/th><\/tr><\/thead>/,
	);
});

test("the work items are listed in the order of their numbers, each linked, the kind and the status as pills, with the slice linked and its title under the pointer", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-2", { epic: 2 });
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { slice: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "Work items"),
		/<tr class="row-open"><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The first task<\/td><td class="status-cell"><span class="status-pill s-open"><span class="sym">○<\/span>open<\/span><\/td><td><\/td><\/tr>\n<tr class="row-started"><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td><td class="kind-cell"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span><\/td><td>The second task<\/td><td class="status-cell"><span class="status-pill s-started"><span class="sym">◐<\/span>started<\/span><\/td><td><a href="\/projects\/AP\/slices\/1" title="You see the thing">slice 1<\/a><\/td><\/tr>/,
	);
});

test("a work item done has a green pill and a green row, a feature a blue pill and a defect a red one", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post("/projects/AP/items", {
		...task("A feature"),
		kind: "feature",
		epic: 2,
	});
	await portal.post("/projects/AP/items", {
		...task("A defect"),
		kind: "defect",
		epic: 2,
	});
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "Work items"),
		/<tr class="row-done">.*<span class="kind-pill k-feature"><span class="sym">◆<\/span>feature<\/span>.*<span class="status-pill s-done"><span class="sym">✓<\/span>done<\/span>[\s\S]*<tr class="row-open">.*<span class="kind-pill k-defect"><span class="sym">▲<\/span>defect<\/span>/,
	);
});

test("the history has the time, who and what happened, oldest first", async () => {
	const portal = await portalWithThreeEpics();
	portal.atMinute(5);
	await portal.post(`${EPICS}/2/edit`, { title: "New", session: 1 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<tr><td class="time">12:00:00<\/td><td>an API caller<\/td><td>created the epic<\/td><\/tr>\n<tr><td class="time">12:05:00<\/td><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td>changed the title to "New"<\/td><\/tr>/,
	);
});

test("the history table of the epic page has no class", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(sectionOf(page, "History"), /<table>\n<thead>/);
});

test("the history names what an edit changed, and the new title, leaving the epic out", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { description: "Why." });
	await portal.post(`${EPICS}/2/edit`, { title: "New", description: "" });

	const page = await epicPage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"changed the description",
		'changed the title to "New" and the description',
	]);
});

test("the history calls the epic it in each placing that names it", async () => {
	const portal = await portalWithThreeEpics();
	const placeInEpic = (item: string, epic: number | null) =>
		place(portal, item, { epic });
	await placeInEpic("AP-1", 2);
	await placeInEpic("AP-2", 1);
	await placeInEpic("AP-2", 2);
	await placeInEpic("AP-1", 3);
	await placeInEpic("AP-2", null);

	const page = await epicPage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"placed AP-1 in it",
		"moved AP-2 into it from epic 1",
		"moved AP-1 out of it to epic 3",
		"took AP-2 out of it",
	]);
});

test("the history leaves out the placings in slices", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-1", { slice: 1 });

	const page = await epicPage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"placed AP-1 (The first task) in it",
	]);
});

test("in the history a work item links to its Item page and another epic to its Epic page", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<td>moved <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span> into it from <a href="\/projects\/AP\/epics\/1" title="The first purpose">epic 1<\/a><\/td>/,
	);
});

test("in the history the other epic of a move out has its title under the pointer, escaped", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/3/edit`, { title: MARKUP });
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-1", { epic: 3 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		new RegExp(
			`out of it to <a href="/projects/AP/epics/3" title="${ESCAPED}">epic 3</a>`,
		),
	);
});

test("the epic the page is about is not linked in the history", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post("/projects/AP/items", { ...task("Placed"), epic: 2 });

	const page = await epicPage(portal);

	assert.doesNotMatch(
		sectionOf(page, "History"),
		/href="\/projects\/AP\/epics\/2"/,
	);
});

test("a work item named in the history is followed by its title, muted, in brackets", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/placed <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> <span class="muted">\(The first task\)<\/span> in it/,
	);
});

test("a work item named in the history that is no longer in the epic has its id alone", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-1", { epic: 3 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/moved <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> out of it to/,
	);
});

test("a line of another day than the page's has its date before the time", async () => {
	const portal = await portalWithThreeEpics();
	portal.atMinute(60 * 24);

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<td class="time">2026-\d\d-\d\d 12:00:00<\/td>/,
	);
});

test("an epic's title arrives escaped in the head and in the tab's title", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { title: MARKUP });

	const page = await epicPage(portal);

	assert.deepEqual(
		[
			page.includes(`<title>Epic 2 ${ESCAPED}</title>`),
			page.includes(`<h2 class="subject-title">${ESCAPED}</h2>`),
			page.includes(`<script>"x"`),
		],
		[true, true, false],
	);
});

test("an epic's description arrives escaped", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { description: MARKUP });

	const page = await epicPage(portal);

	assert.ok(page.includes(`<p class="first-block">${ESCAPED}</p>`));
});

test("a slice's title arrives escaped under the pointer of its link in the table", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${SLICES}/1/edit`, { title: MARKUP });
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-1", { slice: 1 });

	const page = await epicPage(portal);

	assert.ok(sectionOf(page, "Work items").includes(`title="${ESCAPED}"`));
});

test("an epic's number that is markup gets the page of an unknown epic, escaped", async () => {
	const portal = await portalWithThreeEpics();

	const page = await portal.getPage(`${EPICS}/%3Cb%3E`);

	assert.deepEqual(
		[
			page.status,
			page.text.includes("Project AP has no epic &lt;b&gt;."),
			page.text.includes("<b>"),
		],
		[404, true, false],
	);
});
