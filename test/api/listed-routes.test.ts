import assert from "node:assert/strict";
import { test } from "node:test";
import { ListedRoutes } from "../../src/api/listed-routes.ts";

test("a route the table of routes has twice is listed once", () => {
	const routes = new ListedRoutes([
		{ method: "GET", path: "/api/projects/:project/items" },
		{ method: "GET", path: "/api/projects/:project/items" },
	]);

	const listed = routes.notIn([]);

	assert.deepEqual(listed, [
		{ method: "GET", path: "/api/projects/:project/items" },
	]);
});

test("a route of the method ALL, or of a method other than GET and POST, is not listed", () => {
	const routes = new ListedRoutes([
		{ method: "ALL", path: "/mcp/:project" },
		{ method: "PUT", path: "/api/projects" },
		{ method: "POST", path: "/mcp/:project" },
	]);

	const listed = routes.notIn([]);

	assert.deepEqual(listed, [{ method: "POST", path: "/mcp/:project" }]);
});

test("a path with a wildcard, a part with a pattern or a part that may be left out is not listed", () => {
	const routes = new ListedRoutes([
		{ method: "GET", path: "/*" },
		{ method: "GET", path: "/api/projects/:project/*" },
		{ method: "GET", path: "/api/projects/:project/items/:item{[0-9]+}" },
		{ method: "GET", path: "/api/projects/:project/items/:item?" },
	]);

	const listed = routes.notIn([]);

	assert.deepEqual(listed, []);
});

test("every other path is listed: the root, and one with a dot, a trailing slash or a sign such as ~, + or @", () => {
	const routes = new ListedRoutes([
		{ method: "GET", path: "/" },
		{ method: "GET", path: "/v1/logs.json" },
		{ method: "GET", path: "/api/projects/" },
		{ method: "GET", path: "/~home" },
		{ method: "GET", path: "/a+b/@c" },
	]);

	const listed = routes.notIn([]);

	assert.deepEqual(listed, [
		{ method: "GET", path: "/" },
		{ method: "GET", path: "/a+b/@c" },
		{ method: "GET", path: "/api/projects/" },
		{ method: "GET", path: "/v1/logs.json" },
		{ method: "GET", path: "/~home" },
	]);
});

test("a route is found by its method and its path together", () => {
	const routes = new ListedRoutes([{ method: "POST", path: "/api/projects" }]);

	assert.equal(routes.has({ method: "POST", path: "/api/projects" }), true);
	assert.equal(routes.has({ method: "GET", path: "/api/projects" }), false);
});

test("the routes no line names are in the order of their paths, GET before POST for one path", () => {
	const routes = new ListedRoutes([
		{ method: "POST", path: "/b" },
		{ method: "GET", path: "/c" },
		{ method: "GET", path: "/b" },
		{ method: "GET", path: "/a" },
	]);

	const listed = routes.notIn([{ method: "GET", path: "/c" }]);

	assert.deepEqual(listed, [
		{ method: "GET", path: "/a" },
		{ method: "GET", path: "/b" },
		{ method: "POST", path: "/b" },
	]);
});

test("the routes no line names are in the order of their paths as the docs write them, with {project}", () => {
	const routes = new ListedRoutes([
		{ method: "GET", path: "/a/:x" },
		{ method: "GET", path: "/a/b" },
	]);

	const listed = routes.notIn([]);

	assert.deepEqual(listed, [
		{ method: "GET", path: "/a/b" },
		{ method: "GET", path: "/a/:x" },
	]);
});
