import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal, portalWithTwoSessions } from "../api/portal.ts";

// What a browser sends, as the Chromium of this machine was seen to send it.
const BROWSER_ACCEPT =
	"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

const AS_A_BROWSER = { headers: { accept: BROWSER_ACCEPT } };

const ROW_OF_NO_PROJECT =
	'<nav class="pages" aria-label="Pages"><a href="/">All projects</a><a href="/activity">Activity of all projects</a><a href="/api">Pages and API</a><a href="/help">Help</a><a class="about" href="https://ghostsysoutnull.github.io/agents-portal/" target="_blank" rel="noopener">About ↗</a></nav>';

function refusalOf(method: string, path: string): string {
	return `There is no address ${method} ${path}: check the method and the path.`;
}

// The refusal as JSON, as the door words it.
function jsonRefusalOf(method: string, path: string): string {
	return JSON.stringify({ refusal: refusalOf(method, path) });
}

function isPage(response: Response): boolean {
	return (response.headers.get("content-type") ?? "").startsWith("text/html");
}

async function askAsBrowser(portal: Portal, path: string): Promise<Response> {
	return portal.respondTo(path, AS_A_BROWSER);
}

async function pageAt(path: string): Promise<string> {
	const response = await askAsBrowser(await portalWithTwoSessions(), path);
	assert.ok(isPage(response), `${path} is answered with a page`);
	return response.text();
}

test("a browser that asks for an address that is not there gets a page with 404, as HTML that no cache keeps", async () => {
	const portal = await portalWithTwoSessions();

	const response = await askAsBrowser(portal, "/nope");

	assert.equal(response.status, 404);
	assert.equal(
		response.headers.get("content-type"),
		"text/html; charset=utf-8",
	);
	assert.equal(response.headers.get("cache-control"), "no-store");
});

test("the page is headed No such address, which is its title too, and has the line of refusal", async () => {
	const page = await pageAt("/projects/AP/slices");

	assert.match(page, /<title>No such address<\/title>/);
	assert.match(page, /<h1>No such address<\/h1>/);
	assert.ok(
		page.includes(
			`<p class="refusal">${refusalOf("GET", "/projects/AP/slices")}</p>`,
		),
	);
});

test("the page's line is word for word the refusal the JSON has for the same address", async () => {
	const portal = await portalWithTwoSessions();

	const page = await (await askAsBrowser(portal, "/setup/x")).text();
	const json = await (await portal.respondTo("/setup/x")).json();

	assert.ok(page.includes(`<p class="refusal">${json.refusal}</p>`));
});

test("the page's head holds the row of a page of no project alone, with none marked", async () => {
	const page = await pageAt("/nope");

	assert.ok(
		page.includes(`<header class="page-head">${ROW_OF_NO_PROJECT}</header>`),
	);
});

test("the row is the page's one way back: it has no other link but About, to the public site", async () => {
	const page = await pageAt("/nope");

	assert.deepEqual(
		[...page.matchAll(/href="([^"]*)"/g)].map((link) => link[1]),
		[
			"/",
			"/activity",
			"/api",
			"/help",
			"https://ghostsysoutnull.github.io/agents-portal/",
		],
	);
});

test("the page does not say when it was loaded", async () => {
	const page = await pageAt("/nope");

	assert.doesNotMatch(page, /As of/);
});

test("a path inside a project that exists, and inside one that does not, gets the page with the row of no project", async () => {
	for (const path of ["/projects/AP/slices", "/projects/ZZ/slices"]) {
		const page = await pageAt(path);

		assert.ok(page.includes(ROW_OF_NO_PROJECT), path);
		assert.ok(page.includes(refusalOf("GET", path)), path);
	}
});

test("a path whose first part is not api, mcp or v1 gets the page", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/nope",
		"/projects",
		"/projects/AP/",
		"/setup/x",
		"/apix",
		"/api-old/x",
		"/API/x",
		"/v1x/logs",
	]) {
		const response = await askAsBrowser(portal, path);

		assert.equal(response.status, 404, path);
		assert.ok(isPage(response), path);
	}
});

test("a path under api, mcp or v1 is refused as JSON, even to a browser", async () => {
	const portal = await portalWithTwoSessions();

	for (const path of [
		"/api/",
		"/api/x",
		"/api/projects/AP/nowhere",
		"/mcp",
		"/mcp/AP/x",
		"/v1",
		"/v1/x",
	]) {
		const response = await askAsBrowser(portal, path);

		assert.equal(response.status, 404, path);
		assert.equal(await response.text(), jsonRefusalOf("GET", path), path);
	}
});

test("/api itself is the page of pages and API, not the page for an address that is not there", async () => {
	const portal = await portalWithTwoSessions();

	const response = await askAsBrowser(portal, "/api");

	assert.equal(response.status, 200);
	assert.match(await response.text(), /<title>Pages and API<\/title>/);
});

test("an Accept header in capital letters gets the page", async () => {
	const portal = await portalWithTwoSessions();

	const response = await portal.respondTo("/nope", {
		headers: { accept: "TEXT/HTML" },
	});

	assert.ok(isPage(response));
});

test("a request that does not ask for text/html is refused as JSON, as before", async () => {
	const portal = await portalWithTwoSessions();

	for (const accept of [undefined, "*/*", "application/json"]) {
		const headers: Record<string, string> =
			accept === undefined ? {} : { accept };

		const response = await portal.respondTo("/nope", { headers });

		assert.equal(response.status, 404, accept);
		assert.equal(
			response.headers.get("content-type"),
			"application/json",
			accept,
		);
		assert.equal(await response.text(), jsonRefusalOf("GET", "/nope"), accept);
	}
});

test("a request with a method other than GET is refused as JSON, even from a browser", async () => {
	const portal = await portalWithTwoSessions();

	const response = await portal.respondTo("/nope", {
		method: "POST",
		headers: { accept: BROWSER_ACCEPT, "content-type": "application/json" },
		body: "{}",
	});

	assert.equal(response.status, 404);
	assert.equal(await response.text(), jsonRefusalOf("POST", "/nope"));
});

test("a HEAD request from a browser is refused as before, not as a page", async () => {
	const portal = await portalWithTwoSessions();

	const response = await portal.respondTo("/nope", {
		method: "HEAD",
		headers: { accept: BROWSER_ACCEPT },
	});

	assert.equal(response.status, 404);
	assert.equal(response.headers.get("content-type"), "application/json");
});

test("the path is shown decoded, with its characters escaped", async () => {
	const page = await pageAt("/projects/%3Cb%3E/x");

	assert.ok(page.includes(refusalOf("GET", "/projects/&lt;b&gt;/x")));
	assert.doesNotMatch(page, /<b>/);
});

test("the line of refusal may break anywhere, so that a long path wraps inside the page", async () => {
	const page = await pageAt(`/${"x".repeat(1_000)}`);

	assert.match(page, /\.refusal \{ overflow-wrap:anywhere; \}/);
	assert.match(page, /<p class="refusal">/);
});

test("the log at the door has the page's method, path and 404, with no line", async () => {
	const portal = await portalWithTwoSessions();
	portal.forgetLoggedLines();

	await askAsBrowser(portal, "/projects/AP/slices");

	assert.deepEqual(portal.loggedLines(), [
		"12:00:00 GET /projects/AP/slices 404",
	]);
});

test("the log at the door keeps the line of a refusal as JSON", async () => {
	const portal = await portalWithTwoSessions();
	portal.forgetLoggedLines();

	await portal.respondTo("/projects/AP/slices");

	assert.deepEqual(portal.loggedLines(), [
		`12:00:00 GET /projects/AP/slices 404 ${refusalOf("GET", "/projects/AP/slices")}`,
	]);
});

test("a portal with no project answers the page too", async () => {
	const response = await askAsBrowser(new Portal(), "/nope");

	assert.equal(response.status, 404);
	assert.ok(isPage(response));
});
