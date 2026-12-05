import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions, task } from "../api/portal.ts";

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

test("the page says when it was loaded, under the title", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(3);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h1>AP-1 The first task<\/h1>\n<p class="muted">As of <span class="time">12:03:00<\/span>\. Reload to see it as it is now\.<\/p>/,
	);
});

test("the head has the kind and the status as marks, then the slice, then the description with its line breaks", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Described"),
		description: "First line.\nSecond line.",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<p><span class="mark violet">task<\/span> <span class="mark grey">open<\/span><\/p>\n<p>In no slice\.<\/p>\n<p class="text">First line\.\nSecond line\.<\/p>/,
	);
});

test("an empty description says so", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		...task("Not described"),
		description: "",
	});

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<p><span class="mark violet">task<\/span> <span class="mark grey">open<\/span><\/p>\n<p>In no slice\.<\/p>\n<p class="muted">No description\.<\/p>/,
	);
});

test("the sections come in their order, each saying when it has nothing", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h2>Notes<\/h2>\n<p class="muted">No notes\.<\/p>[\s\S]*<h2>Findings<\/h2>\n<p class="muted">No findings\.<\/p>[\s\S]*<h2>Claims<\/h2>\n<p class="muted">No claims\.<\/p>[\s\S]*<h2>Time<\/h2>[\s\S]*<h2>Cost<\/h2>[\s\S]*<h2>Defects caused<\/h2>\n<p class="muted">No defects caused\.<\/p>[\s\S]*<h2>History<\/h2>/,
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

test("a note shows when, who and its text with its line breaks", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", {
		text: "One.\nTwo.",
		session: 1,
	});
	await portal.post("/projects/AP/items/AP-1/note", { text: "Three." });

	const page = await itemPage(portal);

	assert.match(
		page,
		/<span class="time">12:00:00<\/span>, session 1<\/p>\n<p class="text">One\.\nTwo\.<\/p>[\s\S]*, an API caller<\/p>\n<p class="text">Three\.<\/p>/,
	);
});

test("a finding shows its number, when, who found it, whom it counts against and its text", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ countsAgainst: "developer" }),
	);

	const page = await itemPage(portal);

	assert.match(
		page,
		/<tr><td class="number">1<\/td><td class="time">12:00:00<\/td><td>reviewer<\/td><td>developer<\/td><td class="text">A fault\.<\/td><\/tr>/,
	);
});

test("a rejected finding reads rejected in place of whom it counts against", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(
		"/projects/AP/items/AP-1/finding",
		finding({ rejected: true }),
	);

	const page = await itemPage(portal);

	assert.match(page, /<td>reviewer<\/td><td>rejected<\/td>/);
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
		/<tr><td>1<\/td><td class="time">12:05:00<\/td><td>still held<\/td><td class="time">12 min<\/td><\/tr>/,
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
		/<tr><td>1<\/td><td class="time">12:00:00<\/td><td class="time">12:04:00<\/td><td class="time">4 min<\/td><\/tr>/,
	);
});

test("a work item never claimed reads never claimed for its time and its cost", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(
		page,
		/<h2>Time<\/h2>\n<p class="muted">Never claimed\.<\/p>\n<h2>Cost<\/h2>\n<p class="muted">Never claimed\.<\/p>/,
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
		/<h2>Time<\/h2>\n<p>Working time: no data\. Waiting: no data\. Elapsed: 4 min\.<\/p>\n<h2>Cost<\/h2>\n<p class="muted">No data\.<\/p>/,
	);
});

test("a defect shows its cause, linked, and how long it lived", async () => {
	const portal = await portalWithDefectOfFirstTask();

	const page = await itemPage(portal, "AP-3");

	assert.match(
		page,
		/<h2>Cause<\/h2>\n<p>Caused by: <strong><a href="\/projects\/AP\/items\/AP-1">AP-1<\/a><\/strong> <span class="muted">task<\/span> The first task\. It lived 30 min\.<\/p>/,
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
		/<td>session 2<\/td><td>filed the defect<\/td>[\s\S]*<td>session 2<\/td><td>claimed<\/td>[\s\S]*<td>session 2<\/td><td>recorded <a href="\/projects\/AP\/items\/AP-1">AP-1<\/a> as the cause<\/td>[\s\S]*<td>session 2<\/td><td>finished<\/td>/,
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
		/<td>session 1<\/td><td>changed the description<\/td>[\s\S]*<td>an API caller<\/td><td>changed the title and the kind<\/td>[\s\S]*<td>an API caller<\/td><td>changed the title, the description and the kind<\/td>/,
	);
	assert.doesNotMatch(history, /Said once|Retitled|Again/);
});

test("the page links to its Project page in its head, and not to the Activity page", async () => {
	const portal = await portalWithTwoSessions();

	const page = await itemPage(portal);

	assert.match(page, /<p><a href="\/projects\/AP">AP<\/a><\/p>\n<h1>/);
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
		/<tr><td class="time">12:30:00<\/td><td>session 2<\/td><td>filed the defect<\/td><\/tr>/,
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
	assert.match(history, /<td>session 1<\/td><td>recorded a finding<\/td>/);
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
