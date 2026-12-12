import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import { linesWithout } from "../api/lines-without.ts";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";

async function pageOf(portal: Portal, path = "/api"): Promise<string> {
	return (await portal.getPage(path)).text;
}

function textOf(markup: string): string {
	return plainTextOf(new Html(markup)).trim();
}

// The text of an attribute as the browser reads it.
function unescaped(value: string): string {
	return value
		.replaceAll("&quot;", '"')
		.replaceAll("&#39;", "'")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");
}

const ROW_START = '<tr><td class="method-cell">';

// The end of a panel's table: the tables in a fold end on the same line.
const TABLE_END = "</tbody>\n</table>";

// Each row of an address, up to the next row or the end of its table.
function addressRowsOf(page: string): string[] {
	return page
		.split(ROW_START)
		.slice(1)
		.map((rest) => `${ROW_START}${rest.split(TABLE_END)[0]}`);
}

// The row of the address with the given method and address as written.
function rowOf(page: string, method: string, written: string): string {
	const row = addressRowsOf(page).find(
		(candidate) =>
			candidate.includes(`method">${method}</span>`) &&
			textOf(
				/<td>(?:<a class="address"[^>]*>)?<code[^>]*>(.*?)<\/code>/.exec(
					candidate,
				)?.[1] ?? "",
			) === written,
	);
	assert.ok(row, `the page has a row for ${method} ${written}`);
	return row;
}

// The fold of a row, from its summary to its end.
function foldOf(row: string): string {
	const fold = /<details class="takes">[\s\S]*?<\/details>/.exec(row)?.[0];
	assert.ok(fold, "the row has a fold");
	return fold;
}

function tipOf(fold: string): string | undefined {
	const tip = /<summary title="([^"]*)">/.exec(fold)?.[1];
	return tip === undefined ? undefined : unescaped(tip);
}

// The fields' tables of a fold, each row as the text of its cells.
function fieldRowsOf(fold: string): string[][] {
	const tables = [
		...fold.matchAll(/<table class="fields">([\s\S]*?)<\/table>/g),
	];
	return tables.flatMap(([table]) =>
		[...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
			[...(row ?? "").matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) =>
				textOf(cell ?? ""),
			),
		),
	);
}

// What each button that copies holds, by its label: its data as written.
function buttonsOf(markup: string): Record<string, Record<string, string>> {
	const buttons = [
		...markup.matchAll(
			/<button type="button" class="copy"([^>]*)>([^<]*)<\/button>/g,
		),
	];
	return Object.fromEntries(
		buttons.map(([, attributes, label]) => [
			label,
			Object.fromEntries(
				[...(attributes ?? "").matchAll(/ (data-copy-[a-z]+)="([^"]*)"/g)].map(
					([, name, value]) => [name, unescaped(value ?? "")],
				),
			),
		]),
	);
}

// The address the mark after it copies, without where the portal answers.
function markOf(row: string): string | undefined {
	const address =
		/<button type="button" class="copy icon" data-copy-address="([^"]*)"/.exec(
			row,
		)?.[1];
	return address === undefined ? undefined : unescaped(address);
}

function sampleOf(fold: string): string {
	const sample = /<pre class="request">([\s\S]*?)<\/pre>/.exec(fold)?.[1];
	assert.ok(sample, "the fold has a sample");
	return sample;
}

test("a row of an address that takes a body is one line, which opens its fold, with an arrow in a box at its end", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const row = rowOf(page, "POST", "/api/projects/{project}/items");

	assert.match(
		row,
		/<td><details class="takes"><summary title="[^"]*"><span class="what">Creates a work item of any kind, a defect included\.<\/span><span class="more"><svg [^>]*><path [^>]*\/><\/svg><\/span><\/summary>/,
	);
});

test("an address that takes nothing has no arrow and no fold, and its line is as before", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const row = rowOf(page, "GET", "/api/projects");

	assert.doesNotMatch(row, /<details|class="more"/);
	assert.match(row, /<td>All projects\.<\/td><\/tr>/);
});

test("no fold is open when the page loads", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	assert.equal((page.match(/<details class="takes">/g) ?? []).length, 52);
	assert.doesNotMatch(page, /<details[^>]* open/);
});

test("the tip says what the address takes, counted by the rows of its table, then that a click shows it", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const tipAt = (method: string, address: string) =>
		tipOf(foldOf(rowOf(page, method, address)));

	assert.equal(
		tipAt("POST", "/api/projects/{project}/items"),
		"Takes a body of 8 fields, 3 needed. Click for what it takes.",
	);
	assert.equal(
		tipAt("GET", "/api/projects/{project}/items"),
		"Takes 3 queries, none needed. Click for what it takes.",
	);
	assert.equal(
		tipAt("GET", "/api/projects/{project}/search"),
		"Takes 3 queries, 1 needed. Click for what it takes.",
	);
	assert.equal(
		tipAt("GET", "/api/projects/{project}/timeline"),
		"Takes 1 query, none needed. Click for what it takes.",
	);
	assert.equal(
		tipAt("POST", "/api/projects/{project}/items/{item}/archive"),
		"Takes a body of 1 field, none needed. Click for what it takes.",
	);
	assert.equal(
		tipAt("POST", "/api/projects/{project}/sessions/{session}/handoff"),
		"Takes a body of 9 fields, 8 needed. Click for what it takes.",
	);
});

test("an empty body reads so, and its fold has no table, and the sample {}", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(
		rowOf(
			page,
			"POST",
			"/api/projects/{project}/sessions/{session}/handing-off",
		),
	);

	assert.equal(tipOf(fold), "Takes an empty body. Click for what it takes.");
	assert.doesNotMatch(fold, /<table/);
	assert.equal(
		sampleOf(fold),
		"POST /api/projects/AP/sessions/{session}/handing-off\n{}",
	);
});

test("the fold's table has a row for each field, with what fits, its values, its rule and whether it is needed", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "POST", "/api/projects/{project}/items"));

	const rows = fieldRowsOf(fold);
	assert.equal(rows.length, 9);
	assert.deepEqual(rows.slice(0, 2), [
		["Field", "What fits", "Needed"],
		["kind", "one of feature defect task", "yes"],
	]);
	assert.match(
		fold,
		/<td>one of <code>feature<\/code> <code>defect<\/code> <code>task<\/code><\/td>/,
	);
	assert.match(
		fold,
		/<td>text, not empty<div class="muted rule">a title is one line: write it without a line break<\/div><\/td><td><strong>yes<\/strong><\/td>/,
	);
	assert.match(
		fold,
		/<td><code>slice<\/code><\/td><td>whole number from 1<\/td><td><span class="muted">no<\/span><\/td>/,
	);
});

test("a query's table is headed Query", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "GET", "/api/projects/{project}/totals"));

	assert.deepEqual(fieldRowsOf(fold), [
		["Query", "What fits", "Needed"],
		["days", "one of 7 30", "no"],
	]);
});

test("the rules across fields stand under Also, and a fold with none has no Also", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const withRules = foldOf(
		rowOf(page, "POST", "/api/projects/{project}/items"),
	);
	const withNone = foldOf(
		rowOf(page, "POST", "/api/projects/{project}/items/{item}/note"),
	);

	assert.match(
		withRules,
		/<div class="takes-label">Also<\/div><ul class="also"><li>a claim needs the session that claims<\/li><li>a name comes with a claim<\/li><\/ul>/,
	);
	assert.doesNotMatch(withNone, /Also/);
});

test("a body's sample is the method and the address with the chosen project's key, then the JSON with an indent of two spaces", async () => {
	const page = await pageOf(await portalWithTwoSessions(), "/api?project=XY");

	const fold = foldOf(
		rowOf(page, "POST", "/api/projects/{project}/items/{item}/note"),
	);

	assert.equal(
		unescaped(sampleOf(fold)),
		'POST /api/projects/XY/items/{item}/note\n{\n  "text": "text",\n  "session": 1\n}',
	);
});

test("a read's sample is a link to the address with the sample's query", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "GET", "/api/projects/{project}/items"));

	assert.equal(
		sampleOf(fold),
		'GET <a href="/api/projects/AP/items?text=text&amp;kind=feature&amp;status=open">/api/projects/AP/items?text=text&amp;kind=feature&amp;status=open</a>',
	);
});

test("the search's sample is a link, though its address is none, since the sample carries the query it needs", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const row = rowOf(page, "GET", "/api/projects/{project}/search");

	assert.doesNotMatch(row, /<a class="address"/);
	assert.match(
		sampleOf(foldOf(row)),
		/^GET <a href="\/api\/projects\/AP\/search\?text=text&amp;kind=feature&amp;status=open">/,
	);
});

test("a query's values are written as an address needs them", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "GET", "/api/projects/{project}/events"));

	assert.match(
		sampleOf(fold),
		/<a href="\/api\/projects\/AP\/events\?from=2026-01-01T00%3A00%3A00Z">/,
	);
});

test("with no project chosen, {project} stays in the sample, and a read's sample is no link", async () => {
	const page = await pageOf(new Portal());

	const fold = foldOf(rowOf(page, "GET", "/api/projects/{project}/timeline"));

	assert.equal(
		sampleOf(fold),
		"GET /api/projects/{project}/timeline?minutes=2",
	);
});

test("a read's sample has Copy address, with the sample's query, and Copy as curl", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "GET", "/api/projects/{project}/timeline"));

	assert.deepEqual(buttonsOf(fold), {
		"Copy address": {
			"data-copy-address": "/api/projects/AP/timeline?minutes=2",
		},
		"Copy as curl": {
			"data-copy-start": "curl '",
			"data-copy-address": "/api/projects/AP/timeline?minutes=2",
			"data-copy-end": "'",
		},
	});
});

test("a write's sample has Copy body, the JSON, and Copy as curl, a command of three lines with -g for a part left to fill", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(
		rowOf(page, "POST", "/api/projects/{project}/items/{item}/note"),
	);

	assert.deepEqual(buttonsOf(fold), {
		"Copy body": {
			"data-copy-start": '{\n  "text": "text",\n  "session": 1\n}',
		},
		"Copy as curl": {
			"data-copy-start": "curl -g -X POST '",
			"data-copy-address": "/api/projects/AP/items/{item}/note",
			"data-copy-end": `' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\n  "text": "text",\n  "session": 1\n}'`,
		},
	});
});

test("a write with no part left to fill has no -g", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	const fold = foldOf(rowOf(page, "POST", "/api/projects/{project}/items"));

	assert.equal(
		buttonsOf(fold)["Copy as curl"]?.["data-copy-start"],
		"curl -X POST '",
	);
});

test("after every address with a method stands a mark that copies it with the chosen project's key, and the pages have none", async () => {
	const page = await pageOf(await portalWithTwoSessions(), "/api?project=XY");

	assert.equal(
		markOf(rowOf(page, "GET", "/api/projects/{project}/items")),
		"/api/projects/XY/items",
	);
	assert.equal(
		markOf(rowOf(page, "POST", "/api/projects/{project}/items/{item}/claim")),
		"/api/projects/XY/items/{item}/claim",
	);
	assert.equal(markOf(rowOf(page, "POST", "/mcp/{project}")), "/mcp/XY");
	assert.equal(markOf(rowOf(page, "GET", "/setup")), "/setup");
	const pages = page.slice(
		page.indexOf("<h2>Pages"),
		page.indexOf("</section>", page.indexOf("<h2>Pages")),
	);
	assert.doesNotMatch(pages, /<button/);
});

test("with no project chosen, the mark copies the address with {project}", async () => {
	const page = await pageOf(new Portal());

	assert.equal(
		markOf(rowOf(page, "GET", "/api/projects/{project}/items")),
		"/api/projects/{project}/items",
	);
});

test("the panel With no line yet has the mark too", async () => {
	const portal = await portalWithTwoSessions({
		addressLines: linesWithout("POST /api/projects/:project/items"),
	});

	const page = await pageOf(portal);

	const noLine = page.slice(page.indexOf("<h2>With no line yet"));
	assert.equal(
		markOf(rowOf(noLine, "POST", "/api/projects/{project}/items")),
		"/api/projects/AP/items",
	);
});

test("the panel API says under its first line that every GET of a project also takes the query session", async () => {
	const page = await pageOf(await portalWithTwoSessions());

	assert.match(
		page,
		/reads and changes nothing\. <span class="mark amber method">POST<\/span> writes: it takes JSON, and the agents' tools and the scripts call it\.<\/p>\n<p class="muted small">Every GET of a project also takes the query <code>session<\/code>, a session's number: the read then counts as that session's sign of life\.<\/p>/,
	);
});
