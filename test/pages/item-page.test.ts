import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions, task } from "../api/portal.ts";

const MARKUP = `<script>"x"</script> & co`;
const ESCAPED = "&lt;script&gt;&quot;x&quot;&lt;/script&gt; &amp; co";

// The titles of the page's panels, in their order.
function panelHeadings(page: string): string[] {
	return [...page.matchAll(/<section class="panel[^"]*"><h2>([^<]*)/g)].map(
		([, heading]) => heading?.trim() ?? "",
	);
}

const defect = { kind: "defect", title: "A fault in AP-1", description: "" };

async function itemPage(portal: Portal, item = "AP-1"): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP/items/${item}`);
	return text;
}

// AP-1 done by session 1 at noon, and the defect AP-3 filed at minute 30 and
// finished by session 2 at minute 40, with AP-1 as its cause.
async function portalWithDefectOfFirstTask(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	portal.atMinute(30);
	await portal.post("/projects/AP/items", {
		...defect,
		session: 2,
		claim: true,
	});
	portal.atMinute(40);
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 2,
		cause: "AP-1",
	});
	return portal;
}

function finding(fields: object) {
	return { foundBy: "reviewer", text: "A fault.", session: 1, ...fields };
}

test("the Item page is an HTML page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP/items/AP-1");

	assert.deepEqual(
		[page.status, page.contentType],
		[200, "text/html; charset=utf-8"],
	);
});

test("the Item page is behind the same door as the REST API", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage(
		"/projects/AP/items/AP-1",
		"http://evil.example:4270",
	);

	assert.equal(page.status, 403);
});

test("a work item that does not exist gets a page that says so", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP/items/AP-99");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no work item AP-99 in the project AP\./);
});

test("a work item of another project gets a page that says it is not in this one", async () => {
	const portal = await portalWithTwoSessions();

	const page = await portal.getPage("/projects/AP/items/XY-1");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no work item XY-1 in the project AP\./);
});

test("a work item of a project that does not exist gets a page that says the project is missing", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/projects/NOPE/items/NOPE-1");

	assert.equal(page.status, 404);
	assert.match(page.text, /No such project/);
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("the head has the project's name linked to its page, its key, a slash, the slice and the epic, and the clock on the right", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<header class="page-head">\n<div class="title controlled"><h1><a href="\/projects\/AP">Agents Portal<\/a> <span class="key">AP<\/span> <span class="sep">\/<\/span><\/h1><span class="where">in no slice <span class="sep">\/<\/span> in no epic<\/span><\/div>\n<div class="status"><div class="freshness asof"[^>]*><span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>03<span class="colon">:<\/span>00<\/span> <span class="muted small">· reload to see it now<\/span><\/div><\/div>\n<\/header>/,
	);
});

test("the title line has the id, muted, and the title, then the kind and the status as pills on the right, and the tab's title stays as it was", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(page, /<title>AP-1 The first task<\/title>/);
	assert.match(
		page,
		/<\/header>\n<div class="subject"><h2 class="subject-title"><span class="id">AP-1<\/span> The first task<\/h2><div class="subject-state"><span class="kind-pill k-task"><span class="sym">■<\/span>task<\/span> <span class="status-pill s-open"><span class="sym">○<\/span>open<\/span><\/div><\/div>/,
	);
});

test("the title and the project's name arrive escaped", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: MARKUP });
	await portal.post("/projects/AP/items", task(MARKUP));

	const page = await itemPage(portal);

	assert.deepEqual(
		[
			page.includes(`>${ESCAPED}</a> <span class="key">AP</span>`),
			page.includes(`<span class="id">AP-1</span> ${ESCAPED}</h2>`),
			page.includes(`<script>"x"`),
		],
		[true, true, false],
	);
});

test("the description is a panel headed Description, with its first block whole", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Described"),
		description: "First line.\nSecond line.",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<div class="two">\n<section class="panel"><h2>Description<\/h2><div class="panel-body">\n<p class="first-block">First line\.<br>Second line\.<\/p>\n\n<\/div><\/section>\n<\/div>/,
	);
});

test("an empty description says so, muted, with no panel", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Not described"),
		description: "",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(page, /\n<p class="muted">No description\.<\/p>\n/);
	assert.doesNotMatch(page, /<h2>Description<\/h2>/);
});

test("a description of blank lines only says so, with no panel", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Blank"),
		description: "\n  \n",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(page, /<p class="muted">No description\.<\/p>/);
	assert.doesNotMatch(page, /<h2>Description<\/h2>/);
});

test("the sections come in their order, each saying when it has nothing, with no section of claims", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h2>Notes<\/h2><div class="panel-body">\n<p class="muted">No notes\.<\/p>[\s\S]*<h2>Findings<\/h2><div class="panel-body">\n<p class="muted">No findings\.<\/p>[\s\S]*<h2>Time<\/h2>[\s\S]*<h2>Cost<\/h2>[\s\S]*<h2>Defects caused<\/h2><div class="panel-body">\n<p class="muted">No defects caused\.<\/p>[\s\S]*<h2>Commits<\/h2>[\s\S]*<h2>History<\/h2>/,
	);
	assert.deepEqual(panelHeadings(page), [
		"Notes",
		"Findings",
		"Time",
		"Cost",
		"Defects caused",
		"Commits",
		"History",
	]);
	assert.doesNotMatch(page, /Claims|No claims/);
});

test("the figures and the texts come between the head and Notes", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Described"),
		description: "What it is.",
		session: 1,
		claim: true,
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<\/header>\n<div class="subject">[\s\S]*<\/div>\n<div class="tiles">[\s\S]*<div class="two">\n<section class="panel"><h2>Description<\/h2>[\s\S]*<h2>Notes<\/h2>/,
	);
});

test("a work item that is not a defect has no Cause section", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.doesNotMatch(page, /<h2>Cause<\/h2>/);
});

test("a value from the record arrives escaped", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", {
		text: `<script>alert("x")</script> & co`,
	});

	const page = await itemPage(portal);

	assert.match(page, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
	assert.doesNotMatch(page, /<script>alert/);
});

test("each note is a card: its clock time and who added it, muted, then its text in parts, oldest first", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", {
		text: "One.\nTwo.",
		session: 1,
	});
	await portal.post("/projects/AP/items/AP-1/note", { text: "Three." });

	const page = await itemPage(portal);

	assert.match(
		page,
		/<section class="card note"><p class="muted byline"><span class="time">12:00:00<\/span>, <a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/p>\n<p class="first-block">One\.<br>Two\.<\/p>\n<\/section>\n<section class="card note"><p class="muted byline"><span class="time">12:00:00<\/span>, an API caller<\/p>\n<p class="first-block">Three\.<\/p>\n<\/section>/,
	);
});

test("Notes and Findings stand side by side, and every other section after them takes the page's width", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<div class="two">\n<section class="panel"><h2>Notes<\/h2>[\s\S]*<\/section><section class="panel"><h2>Findings<\/h2>[\s\S]*<\/section>\n<\/div>\n<section class="panel"><h2>Time<\/h2>/,
	);
});

test("the heading of Notes has the count of the notes listed", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "One." });
	await portal.post("/projects/AP/items/AP-1/note", { text: "Two." });

	const page = await itemPage(portal);

	assert.match(page, /<h2>Notes <span class="count">2<\/span><\/h2>/);
});

test("a finding shows its number, what was wrong, whom it counts against and who found it as marks, and when", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ countsAgainst: "developer" }),
	);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<tr><td class="number">1<\/td><td class="text">A fault\.<\/td><td><span class="mark blue">developer<\/span><\/td><td><span class="mark amber">reviewer<\/span><\/td><td class="time">12:00:00<\/td><\/tr>/,
	);
});

test("a rejected finding reads rejected, muted and no mark, in place of whom it counts against", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ rejected: true }),
	);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<td><span class="muted">rejected<\/span><\/td><td><span class="mark amber">reviewer<\/span><\/td>/,
	);
});

test("rework with nothing recorded reads none recorded, under the findings", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/No findings\.<\/p>\n<p>Rework, at least: none recorded\.<\/p>/,
	);
});

test("a claim still held reads still held, counted to the time of the answer", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(17);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<tr><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td class="time">12:05:00<\/td><td>still held<\/td><td class="time">12 min<\/td><\/tr>/,
	);
});

test("an ended claim shows from when, to when, and for how long", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(4);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await itemPage(portal);

	assert.match(
		page,
		/<tr><td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td class="time">12:00:00<\/td><td class="time">12:04:00<\/td><td class="time">4 min<\/td><\/tr>/,
	);
});

test("a work item never claimed reads never claimed for its time and its cost", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h2>Time<\/h2><div class="panel-body">\n<p class="muted">Never claimed\.<\/p>\n<\/div><\/section>\n<section class="panel"><h2>Cost<\/h2><div class="panel-body">\n<p class="muted">Never claimed\.<\/p>/,
	);
});

test("a work item claimed with no runs reads no data, with its elapsed time once done", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(4);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h2>Time<\/h2><div class="panel-body">\n<p>Working time: no data\. Waiting: no data\. Elapsed: 4 min\.<\/p>\n[\s\S]*<h2>Cost<\/h2><div class="panel-body">\n<p class="muted">No data\.<\/p>/,
	);
});

test("a defect shows its cause, linked, and how long it lived", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<h2>Cause<\/h2><div class="panel-body">\n<p>Caused by: <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task\. It lived 30 min\.<\/p>/,
	);
});

test("a defect with no cause item reads unknown", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", defect);

	const page = await itemPage(portal, "AP-3");

	assert.match(page, /<p>Caused by: unknown\.<\/p>/);
});

test("the defects a work item caused are listed, linked, with their status", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<li><strong><a href="\/projects\/AP\/items\/AP-3">AP-3<\/a><\/strong> <span class="muted">defect<\/span> A fault in AP-1, done<\/li>/,
	);
});

test("the history tells each event as the feed does, oldest first, leaving the work item itself out", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<td><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td><td>filed the defect<\/td>[\s\S]*<td><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td><td>claimed<\/td>[\s\S]*<td><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td><td>recorded <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> as the cause<\/td>[\s\S]*<td><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td><td>finished<\/td>/,
	);
});

test("the history of a cause names the defect it caused", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<td>recorded AP-1 as the cause of <a href="\/projects\/AP\/items\/AP-3">AP-3<\/a><\/td>/,
	);
});

test("a finding recorded as rejected is one line of the history", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ rejected: true }),
	);

	const page = await itemPage(portal);

	const history = page.slice(page.indexOf("<h2>History</h2>"));
	assert.equal(history.match(/finding/g)?.length, 1);
	assert.match(history, /<td>rejected a finding<\/td>/);
});

test("the history does not repeat the text of a note", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "Only once." });

	const page = await itemPage(portal);

	const history = page.slice(page.indexOf("<h2>History</h2>"));
	assert.match(history, /<td>an API caller<\/td><td>added a note<\/td>/);
	assert.doesNotMatch(history, /Only once/);
});

test("the history tells each edit by what it changed, without the work item and its values", async () => {
	const portal = await portalWithTwoSessions();
	const edit = "/projects/AP/items/AP-1/edit";
	await portal.post(edit, { description: "Said once.", session: 1 });
	await portal.post(edit, { kind: "feature", title: "Retitled" });
	await portal.post(edit, { kind: "task", title: "Again", description: "" });

	const page = await itemPage(portal);

	const history = page.slice(page.indexOf("<h2>History</h2>"));
	assert.match(
		history,
		/<td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td>changed the description<\/td>[\s\S]*<td>an API caller<\/td><td>changed the title and the kind<\/td>[\s\S]*<td>an API caller<\/td><td>changed the title, the description and the kind<\/td>/,
	);
	assert.doesNotMatch(history, /Said once|Retitled|Again/);
});

test("the page links to its Project page in its head, and not to the Activity page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(page, /<h1><a href="\/projects\/AP">Agents Portal<\/a> /);
	assert.doesNotMatch(page, /\/projects\/AP\/activity/);
});

test("the page of a work item that does not exist links to the Project page, and not to the Activity page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal, "AP-99");

	assert.match(page, /<a href="\/projects\/AP">AP<\/a>/);
	assert.doesNotMatch(page, /\/projects\/AP\/activity/);
});

test("a line of the history has its time, who, and the sentence", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<tr><td class="time">12:30:00<\/td><td><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td><td>filed the defect<\/td><\/tr>/,
	);
});

test("the history does not repeat the text of a finding", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ countsAgainst: "developer", text: "Said only once." }),
	);

	const page = await itemPage(portal);

	const history = page.slice(page.indexOf("<h2>History</h2>"));
	assert.match(
		history,
		/<td><a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/td><td>recorded a finding<\/td>/,
	);
	assert.doesNotMatch(history, /Said only once/);
});

test("a defect created before its cause was marked done reads its cause without how long it lived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items", defect);
	portal.atMinute(10);
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 2,
		cause: "AP-1",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<p>Caused by: <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task\.<\/p>/,
	);
});

test("on a defect, Cause sits between Cost and Defects caused", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<h2>Cost<\/h2>[\s\S]*<h2>Cause<\/h2>[\s\S]*<h2>Defects caused<\/h2>[\s\S]*<h2>History<\/h2>/,
	);
});

test("the history writes no titles after the work items it names", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal);

	const history = page.slice(page.indexOf("<h2>History</h2>"));
	assert.doesNotMatch(history, /\(|A fault in AP-1/);
});

// AP-3, described or not, claimed by session 1 at noon and finished at minute
// 4 with a closing note.
async function portalWithClosedTask(description: string): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Closed"),
		description,
		session: 1,
		claim: true,
	});
	portal.atMinute(4);
	await portal.post("/projects/AP/items/AP-3/finish", {
		session: 1,
		closingNote: "It works now.\n\nDone:\n- One thing.",
	});
	return portal;
}

test("the closing note is a panel headed Closing note with a green edge, its clock time and who added it, then its text in parts", async () => {
	const portal = await portalWithClosedTask("What it is.");

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<section class="panel closing"><h2>Closing note<\/h2><div class="panel-body">\n<p class="muted byline"><span class="time">12:04:00<\/span>, <a href="\/projects\/AP\/sessions\/1">session 1<\/a><\/p>\n<p class="first-block">It works now\.<\/p>\n<div class="part"><div class="part-label">Done<\/div>\n<ul><li>One thing\.<\/li>\n<\/ul>\n<\/div>\n\n<\/div><\/section>/,
	);
});

test("the description and the closing note stand side by side, the description first", async () => {
	const portal = await portalWithClosedTask("What it is.");

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<div class="two">\n<section class="panel"><h2>Description<\/h2>[\s\S]*?<\/section><section class="panel closing">[\s\S]*?<\/section>\n<\/div>/,
	);
});

test("the closing note of a work item with no description stands alone under the line No description", async () => {
	const portal = await portalWithClosedTask("");

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<p class="muted">No description\.<\/p>\n<div class="two">\n<section class="panel closing">/,
	);
});

test("the closing note is not listed again under Notes, which then has none", async () => {
	const portal = await portalWithClosedTask("What it is.");

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<h2>Notes<\/h2><div class="panel-body">\n<p class="muted">No notes\.<\/p>/,
	);
	assert.equal(page.match(/It works now\./g)?.length, 1);
});

test("a work item never claimed has no tiles", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.doesNotMatch(page, /class="tiles"/);
});
