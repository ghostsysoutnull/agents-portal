import assert from "node:assert/strict";
import { test } from "node:test";
import { ScenarioRoutes } from "../../src/api/scenario-routes.ts";

const ROUTES = new ScenarioRoutes([
	{
		method: "GET",
		path: "/api/projects/:project/retrospectives/:retrospective",
	},
	{ method: "GET", path: "/api/projects/:project/retrospectives/periods" },
	{ method: "POST", path: "/api/projects/:project/retrospectives" },
	{ method: "GET", path: "/api/projects/:project" },
]);

test("an address with every part filled is called at the route whose parts it fills", () => {
	const route = ROUTES.findRoute({
		method: "GET",
		address: "/api/projects/AP/retrospectives/1",
	});

	assert.deepEqual(route, {
		method: "GET",
		path: "/api/projects/:project/retrospectives/:retrospective",
	});
});

test("where two routes fit, the one with fewer parts to fill is the route", () => {
	const route = ROUTES.findRoute({
		method: "GET",
		address: "/api/projects/AP/retrospectives/periods",
	});

	assert.deepEqual(route, {
		method: "GET",
		path: "/api/projects/:project/retrospectives/periods",
	});
});

test("a route of another method, or of another number of parts, does not fit", () => {
	assert.equal(
		ROUTES.findRoute({ method: "POST", address: "/api/projects/AP" }),
		undefined,
	);
	assert.equal(
		ROUTES.findRoute({ method: "GET", address: "/api/projects/AP/items" }),
		undefined,
	);
});
