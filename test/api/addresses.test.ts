import assert from "node:assert/strict";
import { test } from "node:test";
import {
	ADDRESS_LINES,
	type AddressLine,
	type AddressLines,
} from "../../src/api/address-lines.ts";
import { type Answer, Portal } from "../api/portal.ts";
import { linesWithout } from "./lines-without.ts";

type Listed = { readonly method: string; readonly address: string };

// Every address the answer lists with a line, pages as GET.
function listedWithLine(body: Answer["body"]): Listed[] {
	return [
		...body.pages.map(({ address }: Listed) => ({ method: "GET", address })),
		...body.api.flatMap(({ addresses }: { addresses: Listed[] }) =>
			addresses.map(({ method, address }) => ({ method, address })),
		),
		...body.others.map(({ method, address }: Listed) => ({ method, address })),
	];
}

// Every line of a table, by its method and its address as the docs write it.
function linesOf({ pages, api, others }: AddressLines): Listed[] {
	return [
		...pages.map(({ path }) => ({ method: "GET", address: docsAddress(path) })),
		...[...api.flatMap(({ lines }) => lines), ...others].map(
			({ method, path }) => ({ method, address: docsAddress(path) }),
		),
	];
}

function docsAddress(path: string): string {
	return path.replace(/:(\w+)/g, "{$1}");
}

function keyOf({ method, address }: Listed): string {
	return `${method} ${address}`;
}

test("every route of the portal has a line", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	assert.deepEqual(
		body.noLine,
		[],
		`These routes have no line in src/api/address-lines.ts: ${body.noLine.map(keyOf).join(", ")}`,
	);
});

test("every line of the table has a route", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	const listed = new Set(listedWithLine(body).map(keyOf));
	const withNoRoute = linesOf(ADDRESS_LINES)
		.map(keyOf)
		.filter((key) => !listed.has(key));
	assert.deepEqual(
		withNoRoute,
		[],
		`These lines of src/api/address-lines.ts have no route: ${withNoRoute.join(", ")}`,
	);
});

test("the answer has the record's clock and the counts of a portal with no project", async () => {
	const portal = new Portal();

	const { status, body } = await portal.get("/addresses");

	assert.equal(status, 200);
	assert.equal(body.asOf, "2026-12-04T12:00:00Z");
	assert.equal(body.pages.length, 15);
	assert.equal(
		body.api.flatMap(({ addresses }: { addresses: Listed[] }) => addresses)
			.length,
		77,
	);
	assert.equal(body.others.length, 3);
});

test("the pages are in the order of the table, each with its name, its address and its line", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	assert.deepEqual(
		body.pages.map(({ name }: { name: string }) => name),
		[
			"Projects",
			"Activity of all projects",
			"Project",
			"Activity",
			"Quality",
			"Worktrees",
			"Sessions",
			"Item",
			"Slice",
			"Epic",
			"Session",
			"Retrospective",
			"Pages and API",
			"Help",
			"Help page",
		],
	);
	assert.deepEqual(body.pages[0], {
		name: "Projects",
		address: "/",
		what: "Every project and how it stands.",
	});
	assert.deepEqual(body.pages.at(-3), {
		name: "Pages and API",
		address: "/api",
		what: "This page.",
	});
	assert.deepEqual(
		body.pages.slice(-2).map(({ address }: { address: string }) => address),
		["/help", "/help/{page}"],
	);
});

test("the groups of the API are in the order of the table, with the addresses of a group in theirs", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	assert.deepEqual(
		body.api.map(({ group }: { group: string }) => group),
		[
			"Projects",
			"Sessions and handoffs",
			"Work items",
			"Slices",
			"Epics",
			"What happens now",
			"Quality and retrospectives",
			"Commits and worktrees",
			"Telegram and questions",
			"Help",
		],
	);
	assert.deepEqual(body.api[0].addresses.map(keyOf), [
		"GET /api/projects",
		"POST /api/projects",
		"GET /api/standings",
		"GET /api/activity",
		"GET /api/projects/{project}",
		"GET /api/projects/{project}/search",
		"GET /api/addresses",
	]);
});

test("the addresses for agents and Claude Code are the MCP tools, the telemetry and the setup guide", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	assert.deepEqual(body.others.map(keyOf), [
		"POST /mcp/{project}",
		"POST /v1/logs",
		"GET /setup",
	]);
});

test("an address is written with /api and with each part in braces, under the name the code gives it", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	const slices = body.api.find(
		({ group }: { group: string }) => group === "Slices",
	);
	assert.deepEqual(slices.addresses[2], {
		method: "GET",
		address: "/api/projects/{project}/slices/{number}",
		what: "One slice: its detail, work items, figures and history.",
	});
});

test("the two lines that differ from the sample are the code's", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	const all = body.api.flatMap(
		({ addresses }: { addresses: (Listed & { what: string })[] }) => addresses,
	);
	const whatOf = (address: string) =>
		all.find((listed: Listed) => listed.address === address)?.what;
	assert.equal(
		whatOf("/api/addresses"),
		"Every address the portal answers at, with a line that says what each does.",
	);
	assert.equal(
		whatOf("/api/projects/{project}/events"),
		"The event log itself, from a given time. Without one it is the whole log, which is large.",
	);
});

test("only the search needs a query, its text", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	const needing = body.api
		.flatMap(
			({ addresses }: { addresses: { needsQuery?: string }[] }) => addresses,
		)
		.filter(({ needsQuery }: { needsQuery?: string }) => needsQuery)
		.map(
			({ takes, sample, ...listed }: { takes?: object; sample?: object }) =>
				listed,
		);
	assert.deepEqual(needing, [
		{
			method: "GET",
			address: "/api/projects/{project}/search",
			what: "Searches the project's work items, notes and handoffs for a text.",
			needsQuery: "text",
		},
	]);
});

test("each reading address with no part but the project refuses with 400 without a query only when it says it needs one", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	const { body } = await portal.get("/addresses");
	const reading = body.api
		.flatMap(
			({ addresses }: { addresses: (Listed & { needsQuery?: string })[] }) =>
				addresses,
		)
		.filter(
			({ method, address }: Listed) =>
				method === "GET" && !/\{(?!project\})/.test(address),
		);

	for (const { address, needsQuery } of reading) {
		const path = address.replace(/^\/api/, "").replace("{project}", "AP");
		const { status } = await portal.get(path);

		assert.equal(status, needsQuery === undefined ? 200 : 400, address);
	}
	assert.equal(reading.length, 25);
});

test("no address that answers every method, and no step before the addresses, is listed", async () => {
	const portal = new Portal();

	const { body } = await portal.get("/addresses");

	const all = [...listedWithLine(body), ...body.noLine];
	assert.ok(all.every(({ method }) => method === "GET" || method === "POST"));
	assert.ok(all.every(({ address }) => !address.includes("*")));
	assert.deepEqual(
		all.filter(({ address }) => address === "/mcp/{project}").map(keyOf),
		["POST /mcp/{project}"],
	);
});

test("a route with no line is in noLine, in the order of the paths and GET before POST for one path", async () => {
	const portal = new Portal(undefined, {
		addressLines: linesWithout(
			"GET /setup",
			"POST /api/projects/:project/items",
			"GET /api/projects/:project/items",
		),
	});

	const { body } = await portal.get("/addresses");

	assert.deepEqual(body.noLine, [
		{ method: "GET", address: "/api/projects/{project}/items" },
		{ method: "POST", address: "/api/projects/{project}/items" },
		{ method: "GET", address: "/setup" },
	]);
	assert.deepEqual(body.others.map(keyOf), [
		"POST /mcp/{project}",
		"POST /v1/logs",
	]);
});

test("a page with no line is in noLine too", async () => {
	const portal = new Portal(undefined, {
		addressLines: linesWithout("GET /api"),
	});

	const { body } = await portal.get("/addresses");

	assert.deepEqual(body.noLine, [{ method: "GET", address: "/api" }]);
	assert.equal(body.pages.length, 14);
});

test("a line with no route is not in the answer, and a group none of whose lines has a route is left out", async () => {
	const nothing: AddressLine = {
		method: "GET",
		path: "/api/projects/:project/nothing",
		what: "Nothing.",
	};
	const [projects, ...otherGroups] = ADDRESS_LINES.api;
	assert.ok(projects);
	const portal = new Portal(undefined, {
		addressLines: {
			...ADDRESS_LINES,
			pages: [
				...ADDRESS_LINES.pages,
				{ path: "/nowhere", name: "Nowhere", what: "No page." },
			],
			api: [
				{ group: projects.group, lines: [nothing, ...projects.lines] },
				...otherGroups,
				{ group: "Nothing at all", lines: [nothing] },
			],
		},
	});

	const { body } = await portal.get("/addresses");

	const listed = listedWithLine(body).map(keyOf);
	assert.ok(!listed.includes("GET /api/projects/{project}/nothing"));
	assert.ok(!listed.includes("GET /nowhere"));
	assert.equal(body.api.at(-1).group, "Help");
	assert.equal(body.api[0].addresses[0].address, "/api/projects");
});

test("the page at /api and the API mounted at /api leave each other be, and /api/ is no address", async () => {
	const portal = new Portal();

	const page = await portal.getPage("/api");
	const projects = await portal.get("/projects");
	const slash = await portal.getPage("/api/");

	assert.equal(page.status, 200);
	assert.match(page.contentType, /^text\/html/);
	assert.equal(projects.status, 200);
	assert.deepEqual(projects.body, { projects: [] });
	assert.equal(slash.status, 404);
	assert.deepEqual(JSON.parse(slash.text), {
		refusal: "There is no address GET /api/: check the method and the path.",
	});
});
