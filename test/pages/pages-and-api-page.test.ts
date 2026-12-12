import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import { linesWithout } from "../api/lines-without.ts";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

async function pageOf(portal: Portal, path: string): Promise<string> {
	return (await portal.getPage(path)).text;
}

function textOf(markup: string): string {
	return plainTextOf(new Html(markup)).trim();
}

// The head's line of the project the links open, as text.
function chosenLineOf(page: string): string | undefined {
	const line = /<p class="for-project">(.*?)<\/p>/.exec(page)?.[1];
	return line === undefined ? undefined : textOf(line);
}

// The small line of the head with the counts, as text.
function countsLineOf(page: string): string {
	const line =
		/<h1>Pages and API<\/h1>\n<div class="muted small"><p>(.*?)(?: <span class="muted">·<\/span> <a href="[^"]*">This page as JSON<\/a>)?<\/p>/.exec(
			page,
		);
	assert.ok(line?.[1], "the head has the counts");
	return line[1];
}

// A panel by the heading in its bar, up to the panel's end.
function panelOf(page: string, heading: string): string {
	const start = page.indexOf(`<h2>${heading}`);
	assert.notEqual(start, -1, `the page has the panel ${heading}`);
	return page.slice(start, page.indexOf("</section>", start));
}

// The mark after an address, which copies it.
const MARK = '<button type="button" class="copy icon"[^>]*>.*?</button>';

// The address cell of the row whose address is written as given: its link,
// or none when it is text.
function linkOf(page: string, written: string): string | undefined {
	const cells = [
		...page.matchAll(
			new RegExp(
				`<td>(?:<a class="address" href="(?<link>[^"]*)"><code>(?<linked>.*?)</code></a>|<code class="address">(?<text>.*?)</code>)(?:${MARK})?</td>`,
				"g",
			),
		),
	];
	const cell = cells.find(
		({ groups }) => textOf(groups?.linked ?? groups?.text ?? "") === written,
	);
	assert.ok(cell, `the page has the address ${written}`);
	return cell.groups?.link?.replaceAll("&amp;", "&");
}

test("the page of pages and API is at /api, with its heading and the counts of the answer", async () => {
	const portal = await portalWithTwoSessions();

	const { status, contentType, text } = await portal.getPage("/api");

	assert.equal(status, 200);
	assert.match(contentType, /^text\/html/);
	assert.match(text, /<title>Pages and API<\/title>/);
	assert.equal(
		countsLineOf(text),
		"15 pages, 77 addresses of the API and 3 more.",
	);
});

test("the head says when the page was loaded, and the page does not update itself: its one script copies and calls nothing", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.match(
		page,
		/<span class="muted">As of<\/span> <span class="clock time">12<span class="colon">:<\/span>00/,
	);
	const scripts = page.match(/<script>[\s\S]*?<\/script>/g) ?? [];
	assert.equal(scripts.length, 1);
	assert.match(scripts[0] ?? "", /navigator\.clipboard\.writeText/);
	assert.doesNotMatch(scripts[0] ?? "", /fetch\(|location\.reload|setInterval/);
});

test("with no project in the address the links open the answers of the project created first, and the others follow it", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.equal(
		chosenLineOf(page),
		"The links open the answers for Agents Portal AP · or for Another project",
	);
	assert.match(
		page,
		/<strong><a href="\/projects\/AP">Agents Portal<\/a><\/strong> <span class="key">AP<\/span>/,
	);
	assert.match(page, /<a href="\/api\?project=XY">Another project<\/a>/);
	assert.equal(
		linkOf(page, "/api/projects/{project}/items"),
		"/api/projects/AP/items",
	);
});

test("with the key of a project the links open that project's answers, and the project created first is a choice", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api?project=XY");

	assert.equal(
		chosenLineOf(page),
		"The links open the answers for Another project XY · or for Agents Portal",
	);
	assert.match(page, /<a href="\/api\?project=AP">Agents Portal<\/a>/);
	assert.equal(
		linkOf(page, "/projects/{project}/activity"),
		"/projects/XY/activity",
	);
	assert.equal(linkOf(page, "/api/projects/{project}"), "/api/projects/XY");
});

test("the other projects are each a choice, with a dot between two", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects", { key: "ZZ", name: "Third" });

	const page = await pageOf(portal, "/api?project=XY");

	assert.equal(
		chosenLineOf(page),
		"The links open the answers for Another project XY · or for Agents Portal · Third",
	);
});

test("with one project nothing follows the chosen one", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await pageOf(portal, "/api");

	assert.equal(
		chosenLineOf(page),
		"The links open the answers for Agents Portal AP",
	);
});

test("an empty project in the address is as none", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api?project=");

	assert.equal(
		chosenLineOf(page),
		"The links open the answers for Agents Portal AP · or for Another project",
	);
});

test("a key that no project has is the page that says the project does not exist, with 404 and the refusal's line", async () => {
	const portal = await portalWithTwoSessions();

	for (const [key, line] of [
		["ZZ", "There is no project with the key ZZ: create it first."],
		["ap", "There is no project with the key ap: create it first."],
		[" ", "There is no project with the key  : create it first."],
		["/", "There is no project with the key /: create it first."],
		["../..", "There is no project with the key ../..: create it first."],
		[
			"<script>",
			"There is no project with the key &lt;script&gt;: create it first.",
		],
		["\0", "There is no project with the key \0: create it first."],
		[
			"A".repeat(300),
			`There is no project with the key ${"A".repeat(300)}: create it first.`,
		],
	]) {
		const { status, text } = await portal.getPage(
			`/api?project=${encodeURIComponent(key ?? "")}`,
		);

		assert.equal(status, 404, key);
		assert.match(text, /<h1>No such project<\/h1>/, key);
		assert.ok(text.includes(`<p>${line}</p>`), key);
	}
});

test("the keys . and .. are the page that says a project does not exist, with 404 and the line of an address that is not there", async () => {
	const portal = await portalWithTwoSessions();

	for (const [key, line] of [
		[".", "There is no address GET /projects/: check the method and the path."],
		["..", "There is no address GET /: check the method and the path."],
	]) {
		const { status, text } = await portal.getPage(`/api?project=${key}`);

		assert.equal(status, 404, key);
		assert.match(text, /<h1>No such project<\/h1>/, key);
		assert.ok(text.includes(`<p>${line}</p>`), key);
	}
});

test("on a portal with no project the page is shown, with no line of a chosen project, and an address with the project is text", async () => {
	const portal = new Portal();

	const { status, text } = await portal.getPage("/api");

	assert.equal(status, 200);
	assert.equal(chosenLineOf(text), undefined);
	assert.equal(linkOf(text, "/projects/{project}"), undefined);
	assert.equal(linkOf(text, "/api/projects/{project}/items"), undefined);
	assert.equal(linkOf(text, "/api/projects"), "/api/projects");
	assert.equal(linkOf(text, "/"), "/");
});

test("an address that reads and needs nothing but the project, or nothing, is a link", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.equal(linkOf(page, "/"), "/");
	assert.equal(
		linkOf(page, "/projects/{project}/totals"),
		"/projects/AP/totals",
	);
	assert.equal(linkOf(page, "/api/standings"), "/api/standings");
	assert.equal(linkOf(page, "/api/addresses"), "/api/addresses");
	assert.equal(linkOf(page, "/setup"), "/setup");
});

test("the Activity page of all projects is listed after Projects, with its line, as a link", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const rows = bodyRowsOf(panelOf(page, "Pages"));
	assert.deepEqual(rows[1], [
		"Activity of all projects",
		"/activity",
		// The cells are as the markup writes them.
		"What is happening now in every project: a timeline of the live sessions, each project&#39;s together, and how fast they spend.",
	]);
	assert.equal(linkOf(page, "/activity"), "/activity");
});

test("the activity of all projects is listed after the standings, with its line, as a link", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const rows = bodyRowsOf(panelOf(page, "API"));
	const standings = rows.findIndex(
		([, address]) => address === "/api/standings",
	);
	const [method, address, line] = rows[standings + 1] ?? [];
	assert.deepEqual([method, address], ["GET", "/api/activity"]);
	// The row's line opens a fold, since the address takes a query: the cell
	// holds the line, then the fold's table.
	assert.match(
		line ?? "",
		/^The last minutes of the live sessions of every project, and how fast all projects and each project spend now\./,
	);
	assert.equal(linkOf(page, "/api/activity"), "/api/activity");
});

test("the Sessions page is listed after Worktrees, with its line, as a link", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const rows = bodyRowsOf(panelOf(page, "Pages"));
	const worktrees = rows.findIndex(([name]) => name === "Worktrees");
	assert.deepEqual(rows[worktrees + 1], [
		"Sessions",
		"/projects/{project}/sessions",
		"Every session of a project: how each ended, its cost and its working time.",
	]);
	assert.equal(
		linkOf(page, "/projects/{project}/sessions"),
		"/projects/AP/sessions",
	);
});

test("the line of the address of a project's sessions says each has its cost and its working time", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.match(
		panelOf(page, "API"),
		new RegExp(
			`<code>/api/projects/<span class="part">\\{project\\}</span>/sessions</code></a>${MARK}</td><td>Every session: live, ended and dead, each with its cost and its working time\\.</td>`,
		),
	);
});

test("an address with a part other than the project, or that needs a query, is text", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.equal(linkOf(page, "/projects/{project}/items/{item}"), undefined);
	assert.equal(
		linkOf(page, "/api/projects/{project}/slices/{number}"),
		undefined,
	);
	assert.equal(linkOf(page, "/api/projects/{project}/search"), undefined);
});

test("an address that writes is text, never a link and never a button that calls it: the page's buttons copy", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.equal(linkOf(page, "/api/projects/{project}/lead"), undefined);
	assert.equal(linkOf(page, "/mcp/{project}"), undefined);
	assert.equal(linkOf(page, "/v1/logs"), undefined);
	assert.doesNotMatch(page, /<form/);
	const buttons = page.match(/<button[^>]*>/g) ?? [];
	assert.ok(buttons.length > 0);
	assert.ok(
		buttons.every((button) => /class="copy( icon)?"/.test(button)),
		"every button copies",
	);
});

test("the page's own row, /api, is no link", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.equal(linkOf(page, "/api"), undefined);
});

test("a part to fill stands apart in the address, which keeps it written as {project}", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.match(
		page,
		/<a class="address" href="\/projects\/AP\/activity"><code>\/projects\/<span class="part">\{project\}<\/span>\/activity<\/code><\/a>/,
	);
});

test("the panel Pages has each page with its name, its address and what it shows", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const pages = panelOf(page, "Pages");
	assert.match(pages, /^<h2>Pages <span class="count">15<\/span><\/h2>/);
	const rows = bodyRowsOf(pages);
	assert.equal(rows.length, 15);
	assert.deepEqual(rows[0], [
		"Projects",
		"/",
		"Every project and how it stands.",
	]);
	assert.deepEqual(rows.at(-3), ["Pages and API", "/api", "This page."]);
});

test("the panel API has a row for each group with its count, then the group's addresses with their method and line", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const api = panelOf(page, "API");
	assert.match(api, /^<h2>API <span class="count">77<\/span><\/h2>/);
	assert.match(
		api,
		/<tr class="group"><th colspan="3">Projects <span class="muted count">7<\/span><\/th><\/tr>/,
	);
	assert.match(
		api,
		new RegExp(
			`<tr><td class="method-cell"><span class="mark amber method">POST</span></td><td><code class="address">/api/projects</code>${MARK}</td><td><details class="takes"><summary title="[^"]*"><span class="what">Creates a project\\.</span>`,
		),
	);
	assert.match(
		api,
		/<span class="mark blue method">GET<\/span> reads and changes nothing\. <span class="mark amber method">POST<\/span> writes: it takes JSON, and the agents' tools and the scripts call it\./,
	);
});

test("the panel for agents and Claude Code has the three addresses outside the API", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	const others = panelOf(page, "For agents and Claude Code");
	assert.match(
		others,
		/^<h2>For agents and Claude Code <span class="count">3<\/span><\/h2>/,
	);
	assert.deepEqual(
		bodyRowsOf(others).map(([method, address]) => `${method} ${address}`),
		["POST /mcp/{project}", "POST /v1/logs", "GET /setup"],
	);
});

test("with every route given a line there is no panel With no line yet", async () => {
	const portal = await portalWithTwoSessions();

	const page = await pageOf(portal, "/api");

	assert.doesNotMatch(page, /With no line yet/);
});

test("routes with no line have their panel, with the method and the address alone, and the counts say how many", async () => {
	const portal = await portalWithTwoSessions({
		addressLines: linesWithout(
			"GET /api/projects/:project/items",
			"POST /api/projects/:project/items",
		),
	});

	const page = await pageOf(portal, "/api");

	assert.equal(
		countsLineOf(page),
		"15 pages, 75 addresses of the API and 3 more, and 2 with no line yet.",
	);
	const noLine = panelOf(page, "With no line yet");
	assert.match(
		noLine,
		/^<h2>With no line yet <span class="count">2<\/span><\/h2>/,
	);
	assert.deepEqual(bodyRowsOf(noLine), [
		["GET", "/api/projects/{project}/items"],
		["POST", "/api/projects/{project}/items"],
	]);
	assert.equal(
		linkOf(noLine, "/api/projects/{project}/items"),
		"/api/projects/AP/items",
	);
});

test("one route with no line is counted as one", async () => {
	const portal = await portalWithTwoSessions({
		addressLines: linesWithout("GET /setup"),
	});

	const page = await pageOf(portal, "/api");

	assert.equal(
		countsLineOf(page),
		"15 pages, 77 addresses of the API and 2 more, and 1 with no line yet.",
	);
});

// The link that ends the small line of the head, with the markup before it.
function jsonLinkOf(
	page: string,
): { before: string; href: string } | undefined {
	const found =
		/<h1>Pages and API<\/h1>\n<div class="muted small"><p>(.*?)<span class="muted">·<\/span> <a href="([^"]*)">This page as JSON<\/a><\/p>/.exec(
			page,
		);
	return found?.[1] === undefined || found[2] === undefined
		? undefined
		: { before: found[1], href: found[2] };
}

test("the small line ends with the link This page as JSON to /api/addresses, after the counts", async () => {
	const portal = await portalWithTwoSessions();

	const link = jsonLinkOf(await pageOf(portal, "/api"));

	assert.equal(link?.href, "/api/addresses");
	assert.equal(link?.before, "15 pages, 77 addresses of the API and 3 more. ");
});

test("the link stands after the sentence with the routes that have no line yet", async () => {
	const portal = await portalWithTwoSessions({
		addressLines: linesWithout("GET /setup", "GET /api/projects"),
	});

	const link = jsonLinkOf(await pageOf(portal, "/api"));

	assert.equal(link?.href, "/api/addresses");
	assert.match(link?.before ?? "", /, and 2 with no line yet\. $/);
});

test("on a portal with no project the link is on the small line too", async () => {
	const portal = new Portal();

	const link = jsonLinkOf(await pageOf(portal, "/api"));

	assert.equal(link?.href, "/api/addresses");
});
