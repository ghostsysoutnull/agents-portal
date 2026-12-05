import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal } from "./portal.ts";

test("a request to a host that is not the portal's own is refused", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://evil.example:4270/api/projects");

	assert.equal(answer.status, 403);
	assert.match(answer.body.refusal, /evil\.example:4270/);
});

test("a request on the portal's own port of localhost is let in", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://localhost:4270/api/projects");

	assert.equal(answer.status, 200);
});

test("a request to the portal's host on another port is refused", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://127.0.0.1:9999/api/projects");

	assert.equal(answer.status, 403);
});

test("a write that is not JSON is refused", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://127.0.0.1:4270/api/projects", {
		method: "POST",
		headers: { "content-type": "text/plain" },
		body: JSON.stringify({ key: "AP", name: "Agents Portal" }),
	});

	assert.equal(answer.status, 415);
	assert.deepEqual(await portal.get("/projects"), {
		status: 200,
		body: { projects: [] },
	});
});

test("a write that says it is JSON with a character set is let in", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://127.0.0.1:4270/api/projects", {
		method: "POST",
		headers: { "content-type": "application/json; charset=utf-8" },
		body: JSON.stringify({ key: "AP", name: "Agents Portal" }),
	});

	assert.equal(answer.status, 200);
});

test("a body that is not valid JSON is refused as input that does not fit", async () => {
	const portal = new Portal();

	const answer = await portal.request("http://127.0.0.1:4270/api/projects", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: "{ key: AP",
	});

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /not valid JSON/);
});

test("an address the portal does not have is answered with a refusal", async () => {
	const portal = new Portal();

	const answer = await portal.get("/projects/AP/nowhere");

	assert.equal(answer.status, 404);
	assert.match(
		answer.body.refusal,
		/no address GET \/api\/projects\/AP\/nowhere/,
	);
});
