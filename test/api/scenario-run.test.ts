import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { takes } from "../../src/api/named-input.ts";
import { RouteTakes } from "../../src/api/route-takes.ts";
import type { SamplePortal } from "../../src/api/sample-portal.ts";
import type { ScenarioCall } from "../../src/api/scenario.ts";
import { ScenarioRoutes } from "../../src/api/scenario-routes.ts";
import { ScenarioRun } from "../../src/api/scenario-run.ts";

const THINGS = "/api/things";

type Sent = { readonly address: string; readonly body?: string };

// A sample portal that answers each call with the next of the given
// answers, and keeps what it was sent.
function portalAnswering(...answers: Response[]): {
	readonly portal: SamplePortal;
	readonly sent: Sent[];
} {
	const sent: Sent[] = [];
	const portal: SamplePortal = {
		answer: async (address, init) => {
			sent.push({
				address,
				...(init.body === undefined ? {} : { body: String(init.body) }),
			});
			return answers.shift() ?? Response.json({});
		},
		close: () => undefined,
	};
	return { portal, sent };
}

function runOn(portal: SamplePortal, calls: readonly ScenarioCall[]) {
	const run = new ScenarioRun({
		portal,
		routes: new ScenarioRoutes([
			{ method: "POST", path: THINGS },
			{ method: "GET", path: THINGS },
		]),
		routeTakes: new RouteTakes([
			{
				method: "POST",
				path: "/things",
				handler: takes({ body: z.object({ name: z.string() }) }),
			},
		]),
	});
	return run.run(calls, new AbortController().signal);
}

const POST_THINGS = { method: "POST", path: THINGS } as const;

test("a call that names no body sends the made one, as JSON", async () => {
	const { portal, sent } = portalAnswering();

	await runOn(portal, [{ method: "POST", address: THINGS }]);

	assert.deepEqual(sent, [{ address: THINGS, body: '{"name":"text"}' }]);
});

test("a call that names a body of its own sends it in place of the made one", async () => {
	const { portal, sent } = portalAnswering();

	await runOn(portal, [
		{ method: "POST", address: THINGS, body: { name: "own" } },
	]);

	assert.deepEqual(sent, [{ address: THINGS, body: '{"name":"own"}' }]);
});

test("a query is sent after the address, and is no part of the sample's address", async () => {
	const { portal, sent } = portalAnswering();

	const answers = await runOn(portal, [
		{ method: "GET", address: THINGS, query: { minutes: "2", text: "a b" } },
	]);

	assert.deepEqual(sent, [{ address: `${THINGS}?minutes=2&text=a+b` }]);
	assert.deepEqual(
		answers.findCalled({ method: "GET", path: THINGS })?.sample,
		{
			address: THINGS,
			query: { minutes: "2", text: "a b" },
		},
	);
});

test("the first call of an address is its sample, and that call's answer its answer", async () => {
	const { portal } = portalAnswering(
		Response.json({ first: true }),
		Response.json({ second: true }),
	);

	const answers = await runOn(portal, [
		{ method: "POST", address: THINGS, body: { name: "first" } },
		{ method: "POST", address: THINGS, body: { name: "second" } },
	]);

	assert.deepEqual(answers.findCalled(POST_THINGS), {
		sample: { address: THINGS, body: { name: "first" } },
		answer: { status: 200, body: { first: true } },
	});
});

test("an answer that is not 200 is kept as it is", async () => {
	const { portal } = portalAnswering(
		Response.json({ refusal: "No." }, { status: 409 }),
	);

	const answers = await runOn(portal, [{ method: "POST", address: THINGS }]);

	assert.deepEqual(answers.findCalled(POST_THINGS)?.answer, {
		status: 409,
		body: { refusal: "No." },
	});
});

test("an answer that is no JSON is kept as its text", async () => {
	const { portal } = portalAnswering(new Response("Some text.\n"));

	const answers = await runOn(portal, [{ method: "GET", address: THINGS }]);

	assert.deepEqual(
		answers.findCalled({ method: "GET", path: THINGS })?.answer,
		{
			status: 200,
			text: "Some text.\n",
		},
	);
});

test("a call at an address with no line is sent, and kept for none", async () => {
	const { portal, sent } = portalAnswering();

	const answers = await runOn(portal, [
		{ method: "GET", address: "/api/elsewhere" },
	]);

	assert.equal(sent.length, 1);
	assert.equal(
		answers.findCalled({ method: "GET", path: "/api/elsewhere" }),
		undefined,
	);
});

test("no call is sent once the signal is aborted", async () => {
	const { portal, sent } = portalAnswering();
	const aborted = new AbortController();
	aborted.abort();

	const run = new ScenarioRun({
		portal,
		routes: new ScenarioRoutes([]),
		routeTakes: new RouteTakes([]),
	});

	await assert.rejects(
		run.run([{ method: "GET", address: THINGS }], aborted.signal),
	);
	assert.deepEqual(sent, []);
});
