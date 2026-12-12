import assert from "node:assert/strict";
import { test } from "node:test";
import type { SamplePortal } from "../../src/api/sample-portal.ts";
import { scenarioCalls } from "../../src/api/scenario.ts";
import {
	assembleSamplePortal,
	type SamplePortalAssembler,
} from "../../src/main.ts";
import { linesWithout } from "./lines-without.ts";
import { type Answer, Portal, type PortalOptions } from "./portal.ts";

type ListedAddress = {
	readonly method: string;
	readonly address: string;
	readonly sample?: {
		readonly address?: string;
		readonly query?: object;
		readonly body?: object;
	};
	readonly answer?: { readonly status: number; readonly body: Answer["body"] };
};

const CLAIM = "/api/projects/{project}/items/{item}/claim";

function portalWithSamples(options: PortalOptions = {}): Portal {
	return new Portal(undefined, {
		makeSamplePortal: assembleSamplePortal,
		...options,
	});
}

async function apiAddressesOf(portal: Portal): Promise<ListedAddress[]> {
	const { body } = await portal.get("/addresses");
	return body.api.flatMap(
		({ addresses }: { addresses: ListedAddress[] }) => addresses,
	);
}

async function addressAt(
	portal: Portal,
	method: string,
	address: string,
): Promise<ListedAddress> {
	const listed = (await apiAddressesOf(portal)).find(
		(one) => one.method === method && one.address === address,
	);
	assert.ok(listed, `${method} ${address} is listed`);
	return listed;
}

// Counts the sample portals it makes, each the one the portal would make.
function countingMaker(): {
	readonly made: () => number;
	readonly maker: SamplePortalAssembler;
} {
	let made = 0;
	return {
		made: () => made,
		maker: (setup) => {
			made += 1;
			return assembleSamplePortal(setup);
		},
	};
}

// A sample portal whose every call throws outside an answer.
const THROWING_PORTAL: SamplePortal = {
	answer: async () => {
		throw new Error("the record is broken");
	},
	close: () => undefined,
};

// A sample portal whose calls never end.
const STUCK_PORTAL: SamplePortal = {
	answer: () => new Promise(() => undefined),
	close: () => undefined,
};

const FAILED_LINE =
	/The sample answers of GET \/api\/addresses were not made, and no address has one until the portal starts again: /;

test("an address the scenario called has the sample it sent, with its address filled, and the answer it got", async () => {
	const portal = portalWithSamples();

	const claim = await addressAt(portal, "POST", CLAIM);

	assert.deepEqual(claim.sample, {
		address: "/api/projects/AP/items/AP-2/claim",
		body: { session: 1, sessionName: "text" },
	});
	assert.equal(claim.answer?.status, 200);
	assert.equal(claim.answer?.body.item.id, "AP-2");
	assert.deepEqual(Object.keys(claim).slice(-3), ["takes", "sample", "answer"]);
});

test("an address that takes nothing has a sample with its address alone", async () => {
	const portal = portalWithSamples();

	const projects = await addressAt(portal, "GET", "/api/projects");

	assert.deepEqual(projects.sample, { address: "/api/projects" });
	assert.deepEqual(projects.answer?.body.projects[0].key, "AP");
});

test("a query's sample is the query that was sent, each value a text", async () => {
	const portal = portalWithSamples();

	const timeline = await addressAt(
		portal,
		"GET",
		"/api/projects/{project}/timeline",
	);

	assert.deepEqual(timeline.sample, {
		address: "/api/projects/AP/timeline",
		query: { minutes: "2" },
	});
});

test("a call that names a body of its own sends it in place of the made one", async () => {
	const portal = portalWithSamples();

	const finish = await addressAt(
		portal,
		"POST",
		"/api/projects/{project}/items/{item}/finish",
	);

	assert.deepEqual(finish.sample?.body, { session: 1, closingNote: "text" });
	assert.equal(finish.answer?.status, 200);
});

test("the switch for Telegram is sent off, which the sample portal answers with 200", async () => {
	const portal = portalWithSamples();

	const telegram = await addressAt(
		portal,
		"POST",
		"/api/projects/{project}/telegram",
	);

	assert.deepEqual(telegram.sample?.body, { on: false });
	assert.equal(telegram.answer?.status, 200);
});

test("the sample portal's own GET /addresses has the made samples and no answer", async () => {
	const portal = portalWithSamples();

	const addresses = await addressAt(portal, "GET", "/api/addresses");

	const inside = addresses.answer?.body.api.flatMap(
		({ addresses }: { addresses: ListedAddress[] }) => addresses,
	);
	assert.ok(inside.every((address: ListedAddress) => !("answer" in address)));
	assert.deepEqual(
		inside.find(({ address }: ListedAddress) => address === CLAIM).sample,
		{ body: { session: 1, sessionName: "text" } },
	);
});

test("the sample portal has the table of lines of the portal that makes it", async () => {
	const portal = portalWithSamples({
		addressLines: linesWithout("GET /api/projects/:project/handoffs"),
	});

	const addresses = await addressAt(portal, "GET", "/api/addresses");

	assert.deepEqual(addresses.answer?.body.noLine, [
		{ method: "GET", address: "/api/projects/{project}/handoffs" },
	]);
});

test("the sample portal writes nothing to the portal's own record and logs nothing", async () => {
	const portal = portalWithSamples();
	portal.forgetLoggedLines();

	await portal.get("/addresses");

	assert.deepEqual((await portal.get("/projects")).body, { projects: [] });
	assert.deepEqual(portal.loggedLines(), []);
});

test("the answers are the same each time a portal starts", async () => {
	const first = await apiAddressesOf(portalWithSamples());
	const second = await apiAddressesOf(portalWithSamples());

	assert.deepEqual(JSON.stringify(first), JSON.stringify(second));
});

test("the sample portal's clock starts at 2026-01-01T00:00:00Z and moves on one second with each call", async () => {
	const portal = portalWithSamples();

	const handoff = await addressAt(
		portal,
		"POST",
		"/api/projects/{project}/sessions/{session}/handoff",
	);

	const place = scenarioCalls().findIndex(({ address }) =>
		address.endsWith("/handoff"),
	);
	const expected = Temporal.Instant.from("2026-01-01T00:00:00Z").add({
		seconds: place,
	});
	assert.equal(handoff.answer?.body.handoff.at, expected.toString());
});

test("the sample portal is made and run once, at the first answer, and what it answered is kept", async () => {
	const { made, maker } = countingMaker();
	const portal = new Portal(undefined, { makeSamplePortal: maker });

	const [first, second] = await Promise.all([
		portal.get("/addresses"),
		portal.get("/addresses"),
	]);
	const third = await portal.get("/addresses");

	assert.equal(made(), 1);
	assert.deepEqual(first.body.api, second.body.api);
	assert.deepEqual(first.body.api, third.body.api);
});

test("the tests' portal makes no sample portal: no address has an answer, and one that takes something has its made sample alone", async () => {
	const addresses = await apiAddressesOf(new Portal());

	assert.ok(addresses.every((address) => !("answer" in address)));
	assert.deepEqual(addresses.find(({ address }) => address === CLAIM)?.sample, {
		body: { session: 1, sessionName: "text" },
	});
	assert.ok(
		!(
			"sample" in
			(addresses.find(({ address }) => address === "/api/projects") ?? {})
		),
	);
});

test("an address outside the API has no sample and no answer, ever", async () => {
	const portal = portalWithSamples();

	const { body } = await portal.get("/addresses");

	assert.ok(
		body.others.every(
			(address: object) => !("sample" in address) && !("answer" in address),
		),
	);
});

const FAILED_RUNS: readonly {
	readonly why: string;
	readonly maker: SamplePortalAssembler;
}[] = [
	{
		why: "the sample portal cannot be put together",
		maker: () => {
			throw new Error("no memory left");
		},
	},
	{ why: "a call throws outside an answer", maker: () => THROWING_PORTAL },
];

for (const { why, maker } of FAILED_RUNS) {
	test(`when ${why}, no address has an answer, one line is logged, and the run is not tried again`, async () => {
		let tries = 0;
		const portal = new Portal(undefined, {
			makeSamplePortal: (setup) => {
				tries += 1;
				return maker(setup);
			},
		});
		portal.forgetLoggedLines();

		const first = await apiAddressesOf(portal);
		await portal.get("/addresses");

		assert.equal(tries, 1);
		assert.ok(first.every((address) => !("answer" in address)));
		assert.deepEqual(first.find(({ address }) => address === CLAIM)?.sample, {
			body: { session: 1, sessionName: "text" },
		});
		const failed = portal
			.loggedLines()
			.filter((line) => FAILED_LINE.test(line));
		assert.equal(failed.length, 1);
	});
}

test("a run that takes longer than its limit has failed as a whole, and says how long it had", async () => {
	const portal = new Portal(undefined, {
		makeSamplePortal: () => STUCK_PORTAL,
		sampleRunLimit: Temporal.Duration.from({ milliseconds: 50 }),
	});
	portal.forgetLoggedLines();

	const addresses = await apiAddressesOf(portal);

	assert.ok(addresses.every((address) => !("answer" in address)));
	assert.match(
		portal.loggedLines().join("\n"),
		/until the portal starts again: the scenario took longer than 0\.05 seconds\./,
	);
});

test("the sample portal is closed once the answers are kept", async () => {
	let closed = 0;
	const portal = new Portal(undefined, {
		makeSamplePortal: (setup) => {
			const sample = assembleSamplePortal(setup);
			return {
				answer: (address, init) => sample.answer(address, init),
				close: () => {
					closed += 1;
					sample.close();
				},
			};
		},
	});

	await portal.get("/addresses");

	assert.equal(closed, 1);
});
