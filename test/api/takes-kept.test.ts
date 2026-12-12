import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { z } from "zod";
import type { AddressLines } from "../../src/api/address-lines.ts";
import { AddressesAddress } from "../../src/api/addresses-address.ts";
import { NO_SAMPLE_ANSWERS } from "../../src/api/kept-sample-answers.ts";
import { takes } from "../../src/api/named-input.ts";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import { noon } from "./portal.ts";

const LINES: AddressLines = {
	pages: [],
	api: [
		{
			group: "Things",
			lines: [{ method: "POST", path: "/api/things", what: "Makes a thing." }],
		},
	],
	others: [],
};

// The API alone, with the address of the addresses, and a route of the
// whole app for /api/things.
function apiWithAddresses(): Hono<PortalEnv> {
	const api = new Hono<PortalEnv>();
	new AddressesAddress({
		clock: { now: () => noon },
		lines: LINES,
		routesOfApp: () => [{ method: "POST", path: "/api/things" }],
		samples: NO_SAMPLE_ANSWERS,
	}).addTo(api);
	return api;
}

async function takesOfThings(api: Hono<PortalEnv>): Promise<unknown> {
	const response = await api.request("http://127.0.0.1:4270/addresses");
	const { api: groups } = await response.json();
	return groups[0].addresses[0].takes;
}

test("what an address takes is worked out at the first answer and kept, not at each answer", async () => {
	let wordsRead = 0;
	const counted = z.object({}).refine(() => true, {
		error: () => {
			wordsRead += 1;
			return "a rule";
		},
	});
	const api = apiWithAddresses();
	api.post("/things", takes({ body: counted }), (context) => context.json({}));

	const first = await takesOfThings(api);
	const second = await takesOfThings(api);

	assert.deepEqual(first, second);
	assert.deepEqual(first, {
		body: { fields: [], rules: ["a rule"] },
	});
	assert.equal(wordsRead, 1);
});

test("at the first answer every route of the API is read, whichever was added last", async () => {
	const api = apiWithAddresses();
	api.post("/things", takes({ body: z.object({}) }), (context) =>
		context.json({}),
	);

	const first = await takesOfThings(api);

	assert.deepEqual(first, { body: { fields: [], rules: [] } });
});

test("a check whose words are made from the issue does not break the answer", async () => {
	const name = z
		.string()
		.min(2, { error: (issue) => `too short: ${String(issue.input)}` });
	const api = apiWithAddresses();
	api.post("/things", takes({ body: z.object({ name }) }), (context) =>
		context.json({}),
	);

	const response = await api.request("http://127.0.0.1:4270/addresses");

	assert.equal(response.status, 200);
	const { api: groups } = await response.json();
	assert.deepEqual(groups[0].addresses[0].takes.body.fields, [
		{ name: "name", fits: "value", needed: true },
	]);
});
