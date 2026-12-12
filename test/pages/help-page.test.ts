import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import type { HelpAnswer } from "../../src/pages/help-answer.ts";
import { HelpView } from "../../src/pages/help-view.ts";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";

const BROWSER = {
	headers: { accept: "text/html,application/xhtml+xml" },
};

const HELP_ROW_ENDING =
	'<a href="/api">Pages and API</a><span class="here" aria-current="page">Help</span><a class="about"';

async function helpPage(portal = new Portal()): Promise<string> {
	return (await portal.getPage("/help/new-project")).text;
}

function newFolder(context: TestContext): string {
	const folder = mkdtempSync(join(tmpdir(), "portal-help-page-"));
	context.after(() => rmSync(folder, { recursive: true, force: true }));
	return folder;
}

function writeDoc(folder: string, doc: string): void {
	mkdirSync(join(folder, "docs/help"), { recursive: true });
	writeFileSync(join(folder, "docs/help/new-project.md"), doc);
}

test("/help/new-project is answered with 200 as HTML that no cache keeps", async () => {
	const portal = new Portal();

	const response = await portal.respondTo("/help/new-project");

	assert.equal(response.status, 200);
	assert.equal(
		response.headers.get("content-type"),
		"text/html; charset=utf-8",
	);
	assert.equal(response.headers.get("cache-control"), "no-store");
});

test("the page's title is Help: and the title of the help page, and the page has no other heading but it", async () => {
	const page = await helpPage();

	assert.match(page, /<title>Help: A new project on the portal<\/title>/);
	assert.equal(page.match(/<h1>/g)?.length, 1);
	assert.match(page, /<h1>A new project on the portal<\/h1>/);
});

test("the row is the row of a page of no project, with Help marked and no link", async () => {
	const page = await helpPage(await portalWithTwoSessions());

	assert.ok(
		page.includes(
			'<nav class="pages" aria-label="Pages"><a href="/">All projects</a>',
		),
	);
	assert.ok(page.includes(HELP_ROW_ENDING));
});

test("the head says Help and the page's number of how many the list holds, and has no As of", async () => {
	const page = await helpPage();

	assert.ok(
		page.includes('<p>Help <span class="muted">·</span> page 1 of 1</p>'),
	);
	assert.doesNotMatch(page, /As of/);
});

test("the list at the left has the help pages, the open one marked and no link", async () => {
	const page = await helpPage();

	assert.ok(
		page.includes(
			'<nav class="help-list" aria-label="Help pages">\n<h2>Help</h2>\n<ol>\n<li><span class="here" aria-current="page">A new project on the portal</span></li>\n</ol>',
		),
	);
});

test("the page has no Next line while the list has one page", async () => {
	const page = await helpPage();

	assert.doesNotMatch(page, /Next:/);
});

test("the text is the doc's: the lead, then a panel for each ## and none for the title", async () => {
	const page = await helpPage();

	assert.match(
		page,
		/<p class="lead">The portal brings a project three skills/,
	);
	assert.deepEqual(
		[...page.matchAll(/<section class="panel"><h2>([^<]*)<\/h2>/g)].map(
			([, heading]) => heading,
		),
		[
			"The least a project needs",
			"What the setup writes in the repository",
			"What the skills ask of the project&#39;s agents",
			"Cutting what a skill asks",
		],
	);
	assert.ok(page.includes('<span class="mark asked">asked</span>'));
	assert.ok(page.includes('<span class="mark refused">refused</span>'));
});

test("the page shows nothing but what the answer holds: a doc of its own is shown", async (context) => {
	const folder = newFolder(context);
	writeDoc(
		folder,
		"# Ignored\n\nThe own lead at {portal}.\n\n## Own panel\n\nOwn text.\n",
	);
	const portal = new Portal(undefined, { folder });

	const page = await helpPage(portal);

	assert.ok(
		page.includes('<p class="lead">The own lead at http://127.0.0.1:4270.</p>'),
	);
	assert.ok(page.includes("<h2>Own panel</h2>"));
	assert.ok(!page.includes("Ignored"));
});

test("the page is read again at each call", async (context) => {
	const folder = newFolder(context);
	writeDoc(folder, "# T\n\nFirst.\n");
	const portal = new Portal(undefined, { folder });
	await helpPage(portal);
	writeDoc(folder, "# T\n\nSecond.\n");

	assert.ok((await helpPage(portal)).includes("Second."));
});

test("a page whose doc cannot be read has the head with the row alone, Help marked, the line under it, and 500", async (context) => {
	const folder = newFolder(context);
	const portal = new Portal(undefined, { folder });

	const { status, text } = await portal.getPage("/help/new-project");

	assert.equal(status, 500);
	assert.ok(text.includes(`<header class="page-head">`));
	assert.ok(text.includes(HELP_ROW_ENDING));
	assert.ok(
		text.includes(
			`</header>\n<p class="refusal">The portal cannot read its help page ${folder}/docs/help/new-project.md (ENOENT): check that the file is in the portal&#39;s folder and can be read.</p>`,
		),
	);
	assert.doesNotMatch(
		text.slice(text.indexOf("<body>")),
		/help-list|<h1>|As of/,
	);
});

test("a name that is not in the list gets the page for an address that is not there, with the line of its own address", async () => {
	const portal = new Portal();

	for (const name of ["nope", "setting-up", "..%2Fsetup%2Fsetup-guide"]) {
		const response = await portal.respondTo(`/help/${name}`, BROWSER);
		const text = await response.text();

		assert.equal(response.status, 404, name);
		assert.match(text, /<h1>No such address<\/h1>/, name);
		assert.ok(
			text.includes(
				`<p class="refusal">There is no address GET /help/${name}: check the method and the path.</p>`,
			),
			name,
		);
		assert.doesNotMatch(text, /\/api\/help/, name);
	}
});

test("the line for a name that is not there names that name as the caller wrote it", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/help/nope");

	assert.ok(
		text.includes(
			'<p class="refusal">There is no address GET /help/nope: check the method and the path.</p>',
		),
	);
});

test("a page of a project has the link Help to /help, not marked", async () => {
	const portal = await portalWithTwoSessions();

	const { text } = await portal.getPage("/projects/AP");

	assert.ok(
		text.includes(
			'<a href="/api?project=AP">Pages and API</a><a href="/help">Help</a><a class="about"',
		),
	);
});

function answerOf(names: readonly string[], open: string): HelpAnswer {
	const pages = names.map((name) => ({ name, title: `Title of ${name}` }));
	return {
		page: { name: open, title: `Title of ${open}`, text: "# T\n\nLead.\n" },
		pages,
	};
}

test("a help page that is not the last has Next and a link to the next one, and the head counts its place", () => {
	const page = new HelpView(answerOf(["one", "two", "three"], "two"))
		.render()
		.toString();

	assert.ok(
		page.includes(
			'<p class="muted small">Next: <a href="/help/three">Title of three</a></p>',
		),
	);
	assert.ok(page.includes("page 2 of 3"));
});

test("the first help page of several has Next, and the list links to the others", () => {
	const page = new HelpView(answerOf(["one", "two"], "one"))
		.render()
		.toString();

	assert.ok(page.includes('Next: <a href="/help/two">Title of two</a>'));
	assert.ok(page.includes('<li><a href="/help/two">Title of two</a></li>'));
	assert.ok(
		page.includes(
			'<li><span class="here" aria-current="page">Title of one</span></li>',
		),
	);
});

test("the last help page of several has no Next", () => {
	const page = new HelpView(answerOf(["one", "two"], "two"))
		.render()
		.toString();

	assert.doesNotMatch(page, /Next:/);
	assert.ok(page.includes("page 2 of 2"));
});

test("the page of pages and API lists Help as a link and Help page as text, and the two addresses of the API in the group Help", async () => {
	const portal = await portalWithTwoSessions();

	const { text } = await portal.getPage("/api");

	assert.ok(
		text.includes('<a class="address" href="/help"><code>/help</code></a>'),
	);
	assert.ok(
		text.includes(
			'<code class="address">/help/<span class="part">{page}</span></code>',
		),
	);
	assert.ok(
		text.includes(
			'<a class="address" href="/api/help"><code>/api/help</code></a>',
		),
	);
	assert.ok(
		text.includes(
			'<code class="address">/api/help/<span class="part">{page}</span></code>',
		),
	);
	assert.match(
		text,
		/<th colspan="3">Help <span class="muted count">2<\/span><\/th>/,
	);
});
