import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { z } from "zod";
import { readBody, readQuery } from "../../src/api/input.ts";
import { findNamedInput, takes } from "../../src/api/named-input.ts";
import type { PortalEnv } from "../../src/api/portal-env.ts";

const Body = z.object({ text: z.string() });

const SameFields = z.object({ text: z.string() });

const Query = z.object({ minutes: z.string().optional() });

const ORIGIN = "http://127.0.0.1:4270";

// An app that answers a fault with 500 and the error's message.
function appWithFaults(): Hono<PortalEnv> {
	const app = new Hono<PortalEnv>();
	app.onError((error, context) => context.text(error.message, 500));
	return app;
}

// The status and the text of a fault.
async function faultOf(answer: Response | Promise<Response>): Promise<string> {
	const response = await answer;
	assert.equal(response.status, 500);
	return response.text();
}

async function postTo(app: Hono<PortalEnv>, body: string): Promise<Response> {
	return app.request(`${ORIGIN}/things`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body,
	});
}

test("a body the route names is read", async () => {
	const app = appWithFaults();
	app.post("/things", takes({ body: Body }), async (context) =>
		context.json(await readBody(context, Body)),
	);

	const response = await postTo(app, '{"text":"a"}');

	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { text: "a" });
});

test("a body the route does not name is a fault, which says the address and what to do", async () => {
	const app = appWithFaults();
	app.post("/things", async (context) =>
		context.json(await readBody(context, Body)),
	);

	assert.equal(
		await faultOf(postTo(app, '{"text":"a"}')),
		"The address POST /things checks a body its route does not name: name the schema with takes() before the address's code.",
	);
});

test("a named schema is compared as the same thing, not by its fields", async () => {
	const app = appWithFaults();
	app.post("/things", takes({ body: SameFields }), async (context) =>
		context.json(await readBody(context, Body)),
	);

	assert.match(await faultOf(postTo(app, '{"text":"a"}')), /checks a body/);
});

test("the name is checked before the body is read, so a body that is no JSON does not hide it", async () => {
	const app = appWithFaults();
	app.post("/things", takes({ query: Body }), async (context) =>
		context.json(await readBody(context, Body)),
	);

	assert.match(await faultOf(postTo(app, "not json")), /checks a body/);
});

test("a query the route names is read, and one it does not name is a fault", async () => {
	const app = appWithFaults();
	app.get("/named", takes({ query: Query }), (context) =>
		context.json(readQuery(context, Query)),
	);
	app.get("/unnamed", takes({ body: Query }), (context) =>
		context.json(readQuery(context, Query)),
	);

	const named = await app.request(`${ORIGIN}/named?minutes=2`);

	assert.deepEqual(await named.json(), { minutes: "2" });
	assert.match(
		await faultOf(app.request(`${ORIGIN}/unnamed`)),
		/^The address GET \/unnamed checks a query its route does not name/,
	);
});

test("the step keeps what it names, which the table of routes then shows", () => {
	const app = appWithFaults();
	app.post("/things", takes({ body: Body }), (context) => context.json({}));

	const named = app.routes.map(({ handler }) => findNamedInput(handler));

	assert.equal(named.length, 2);
	assert.equal(named[0]?.body, Body);
	assert.equal(named[1], undefined);
});
