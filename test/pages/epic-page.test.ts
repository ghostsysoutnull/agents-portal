import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions, task } from "../api/portal.ts";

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
	const start = page.indexOf(`<h2>${heading}</h2>`);
	const next = page.indexOf("<h2>", start + 1);
	return page.slice(start, next === -1 ? undefined : next);
}

// The sentences of the History section, without their links.
function historySentences(page: string): string[] {
	const history = sectionOf(page, "History").replace(/<\/?a[^>]*>/g, "");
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

test("the head has the Project page, the number and the title, when it was loaded, its state as a mark, how far it is and the description", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, {
		description: "First line.\nSecond line.",
	});
	portal.atMinute(3);

	const page = await epicPage(portal);

	assert.match(
		page,
		/<p><a href="\/projects\/AP">AP<\/a><\/p>\n<h1>Epic 2 The second purpose<\/h1>\n<p class="muted">As of <span class="time">12:03:00<\/span>\. Reload to see it as it is now\.<\/p>\n<p><span class="mark grey">open<\/span> no work items<\/p>\n<p class="text">First line\.\nSecond line\.<\/p>/,
	);
});

test("an empty description says so", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(page, /<p class="muted">No description\.<\/p>/);
});

test("an epic with one work item not done reads open as a mark, 0 of 1 work item done", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.match(
		page,
		/<p><span class="mark grey">open<\/span> 0 of 1 work item done<\/p>/,
	);
});

test("an epic with work started reads under way as a blue mark, with how many of them are done", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { epic: 2 });
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		page,
		/<p><span class="mark blue">under way<\/span> 1 of 2 work items done<\/p>/,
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
		/<p><span class="mark green">all done<\/span> 1 of 1 work item done<\/p>/,
	);
});

test("the sections come in their order, Work items saying when it has none", async () => {
	const portal = await portalWithThreeEpics();

	const page = await epicPage(portal);

	assert.match(
		page,
		/<h1>[\s\S]*<h2>Work items<\/h2>\n<p class="muted">No work items\.<\/p>\n<h2>History<\/h2>/,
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

test("the work items are listed in the order of their numbers, each linked, the kind and the status as marks, with the slice linked and its title under the pointer", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-2", { epic: 2 });
	await place(portal, "AP-1", { epic: 2 });
	await place(portal, "AP-2", { slice: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "Work items"),
		/<tr><td><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/td><td><span class="mark violet">task<\/span><\/td><td>The first task<\/td><td><span class="mark grey">open<\/span><\/td><td><\/td><\/tr>\n<tr><td><a href="\/projects\/AP\/items\/AP-2">AP-2<\/a><\/td><td><span class="mark violet">task<\/span><\/td><td>The second task<\/td><td><span class="mark amber">started<\/span><\/td><td><a href="\/projects\/AP\/slices\/1" title="You see the thing">slice 1<\/a><\/td><\/tr>/,
	);
});

test("the history has the time, who and what happened, oldest first", async () => {
	const portal = await portalWithThreeEpics();
	portal.atMinute(5);
	await portal.post(`${EPICS}/2/edit`, { title: "New", session: 1 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<tr><td class="time">12:00:00<\/td><td>an API caller<\/td><td>created the epic<\/td><\/tr>\n<tr><td class="time">12:05:00<\/td><td>session 1<\/td><td>changed the title<\/td><\/tr>/,
	);
});

test("the history names what an edit changed, leaving the epic out", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { description: "Why." });
	await portal.post(`${EPICS}/2/edit`, { title: "New", description: "" });

	const page = await epicPage(portal);

	assert.deepEqual(historySentences(page).slice(1), [
		"changed the description",
		"changed the title and the description",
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

	assert.deepEqual(historySentences(page).slice(1), ["placed AP-1 in it"]);
});

test("in the history a work item links to its Item page and another epic to its Epic page, with no title under the pointer", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 1 });
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.match(
		sectionOf(page, "History"),
		/<td>moved <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> into it from <a href="\/projects\/AP\/epics\/1">epic 1<\/a><\/td>/,
	);
});

test("the epic the page is about is not linked on its own page", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post("/projects/AP/items", { ...task("Placed"), epic: 2 });

	const page = await epicPage(portal);

	assert.doesNotMatch(page, /href="\/projects\/AP\/epics\/2"/);
});

test("the history writes no titles after the work items it names", async () => {
	const portal = await portalWithThreeEpics();
	await place(portal, "AP-1", { epic: 2 });

	const page = await epicPage(portal);

	assert.doesNotMatch(sectionOf(page, "History"), /\(|The first task/);
});

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

test("an epic's title arrives escaped in the head and in the tab's title", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { title: MARKUP });

	const page = await epicPage(portal);

	assert.deepEqual(
		[
			page.includes(`<title>Epic 2 ${ESCAPED}</title>`),
			page.includes(`<h1>Epic 2 ${ESCAPED}</h1>`),
			page.includes(`<script>"x"`),
		],
		[true, true, false],
	);
});

test("an epic's description arrives escaped", async () => {
	const portal = await portalWithThreeEpics();
	await portal.post(`${EPICS}/2/edit`, { description: MARKUP });

	const page = await epicPage(portal);

	assert.ok(page.includes(`<p class="text">${ESCAPED}</p>`));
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
