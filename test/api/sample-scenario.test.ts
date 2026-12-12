import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS_LINES } from "../../src/api/address-lines.ts";
import { keyOf } from "../../src/api/listed-routes.ts";
import { callTimeOf } from "../../src/api/sample-clock.ts";
import { scenarioCalls } from "../../src/api/scenario.ts";
import { ScenarioRoutes } from "../../src/api/scenario-routes.ts";
import { assembleSamplePortal } from "../../src/main.ts";
import { type Answer, Portal } from "./portal.ts";

const API_LINES = ADDRESS_LINES.api.flatMap(({ lines }) => lines);

const REFUSED_INPUT = /^The input does not fit at /;

type CalledAddress = {
	readonly method: string;
	readonly address: string;
	readonly answer?: { readonly status: number; readonly body?: unknown };
};

// The addresses of the API, as GET /addresses answers them on a portal that
// runs the scenario.
async function calledAddresses(): Promise<CalledAddress[]> {
	const portal = new Portal(undefined, {
		makeSamplePortal: assembleSamplePortal,
	});
	const { body } = await portal.get("/addresses");
	return body.api.flatMap(
		({ addresses }: { addresses: CalledAddress[] }) => addresses,
	);
}

function refusalOf({ answer }: CalledAddress): string {
	const body = answer?.body as { refusal?: string } | undefined;
	return body?.refusal ?? "";
}

test("every address of the API that has a line is called by the scenario", () => {
	const routes = new ScenarioRoutes(API_LINES);
	const called = new Set(
		scenarioCalls().flatMap((call) => {
			const route = routes.findRoute(call);
			return route === undefined ? [] : [keyOf(route)];
		}),
	);

	const notCalled = API_LINES.map(keyOf).filter((key) => !called.has(key));

	assert.deepEqual(
		notCalled,
		[],
		`The scenario in src/api/scenario.ts calls none of: ${notCalled.join(", ")}`,
	);
});

test("every call of the scenario is at an address of the API that has a line", () => {
	const routes = new ScenarioRoutes(API_LINES);

	const withNoLine = scenarioCalls()
		.filter((call) => routes.findRoute(call) === undefined)
		.map(({ method, address }) => `${method} ${address}`);

	assert.deepEqual(withNoLine, []);
});

test("the query and the body of every sample fit their schemas", async () => {
	const addresses = await calledAddresses();

	const notFitting = addresses
		.filter((address) => REFUSED_INPUT.test(refusalOf(address)))
		.map(
			(address) =>
				`${address.method} ${address.address}: ${refusalOf(address)}`,
		);

	assert.deepEqual(notFitting, [], notFitting.join("; "));
});

test("every sample of the scenario answers 200", async () => {
	const addresses = await calledAddresses();

	const notDone = addresses
		.filter(({ answer }) => answer?.status !== 200)
		.map(
			(address) =>
				`${address.method} ${address.address}: ${address.answer?.status} ${refusalOf(address)}`,
		);

	assert.deepEqual(notDone, [], notDone.join("; "));
});

test("the whole answer of GET /addresses with its samples' answers stays under 300,000 characters", async () => {
	const portal = new Portal(undefined, {
		makeSamplePortal: assembleSamplePortal,
	});

	const response = await portal.respondTo("/api/addresses");

	const size = (await response.text()).length;
	assert.ok(size < 300_000, `the answer has ${size.toLocaleString("en")}`);
});

test("the event log is asked from the time of the last call before it that wrote", () => {
	const calls = scenarioCalls();

	const place = calls.findIndex(({ address }) => address.endsWith("/events"));

	const lastWrite = calls
		.slice(0, place)
		.findLastIndex(({ method }) => method === "POST");
	assert.deepEqual(calls[place]?.query, {
		from: callTimeOf(lastWrite).toString(),
	});
});

test("the event log's sample answers the events of the last call that wrote, and no other", async () => {
	const addresses = await calledAddresses();

	const events = addresses.find(({ address }) =>
		address.endsWith("/events"),
	) as CalledAddress & { sample: { query: { from: string } } };

	assert.ok(events.answer);
	const answered = (events.answer.body as Answer["body"]).events;
	assert.ok(answered.length > 0);
	assert.ok(
		answered.every(({ at }: { at: string }) => at === events.sample.query.from),
	);
});

test("the samples of the search and of the list of work items each answer with at least one entry", async () => {
	const addresses = await calledAddresses();
	const answerAt = (address: string) =>
		addresses.find((called) => called.address === address)?.answer
			?.body as Answer["body"];

	const search = answerAt("/api/projects/{project}/search");
	const items = answerAt("/api/projects/{project}/items");

	assert.ok(search.matches.length > 0, "the search finds something");
	assert.ok(items.items.length > 0, "the list has a work item");
});
