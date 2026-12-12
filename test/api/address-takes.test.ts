import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	FieldRow,
	InputSample,
	TakenPart,
	Takes,
} from "../../src/api/taken-input.ts";
import { type Answer, Portal } from "./portal.ts";

type ListedAddress = {
	readonly method: "GET" | "POST";
	readonly address: string;
	readonly what: string;
	readonly takes?: Takes;
	readonly sample?: InputSample;
};

// Every address of the API the answer lists, in its order.
async function apiAddressesOf(portal: Portal): Promise<ListedAddress[]> {
	const { body } = await portal.get("/addresses");
	return body.api.flatMap(
		({ addresses }: { addresses: ListedAddress[] }) => addresses,
	);
}

async function listedAt(
	method: string,
	address: string,
): Promise<ListedAddress> {
	const listed = (await apiAddressesOf(new Portal())).find(
		(one) => one.method === method && one.address === address,
	);
	assert.ok(listed, `${method} ${address} is listed`);
	return listed;
}

async function takesAt(method: string, address: string): Promise<Takes> {
	const { takes } = await listedAt(method, address);
	assert.ok(takes, `${method} ${address} has a takes`);
	return takes;
}

async function sampleAt(method: string, address: string): Promise<InputSample> {
	const { sample } = await listedAt(method, address);
	assert.ok(sample, `${method} ${address} has a sample`);
	return sample;
}

type TakenPartOf = {
	readonly address: ListedAddress;
	readonly part: TakenPart;
	readonly name: "query" | "body";
	readonly sample: unknown;
};

// Each address with a takes, with each part it takes and the made sample of
// that part.
async function takenParts(portal: Portal): Promise<TakenPartOf[]> {
	return (await apiAddressesOf(portal)).flatMap((address) =>
		(["query", "body"] as const).flatMap((name) => {
			const part = address.takes?.[name];
			return part === undefined
				? []
				: [{ address, part, name, sample: address.sample?.[name] }];
		}),
	);
}

const REFUSED_INPUT = /^The input does not fit at /;

test("every field of every address that takes a query or a body has words for what fits it", async () => {
	const parts = await takenParts(new Portal());

	const withNoWords = parts.flatMap(({ address, part, name }) =>
		part.fields
			.filter(({ fits }) => fits.includes("value"))
			.map(
				(field) =>
					`${address.method} ${address.address}, the ${name}'s field ${field.name}`,
			),
	);
	assert.deepEqual(
		withNoWords,
		[],
		`These have no words in src/api/fits-words.ts: ${withNoWords.join("; ")}`,
	);
});

test("every address that checks its input names it: 6 queries and 46 bodies, and every POST of the API has a body", async () => {
	const addresses = await apiAddressesOf(new Portal());

	const withQuery = addresses.filter(({ takes }) => takes?.query);
	const withBody = addresses.filter(({ takes }) => takes?.body);
	assert.deepEqual(
		withQuery.map(({ address }) => address),
		[
			"/api/activity",
			"/api/projects/{project}/search",
			"/api/projects/{project}/items",
			"/api/projects/{project}/timeline",
			"/api/projects/{project}/events",
			"/api/projects/{project}/totals",
		],
	);
	assert.equal(withBody.length, 46);
	assert.deepEqual(
		addresses.filter(({ method, takes }) => method === "POST" && !takes?.body),
		[],
	);
});

// The address as a test calls it, with the given project and 1 for each
// other part to fill.
function filled(address: string, project: string): string {
	return address
		.replace(/^\/api/, "")
		.replace("{project}", project)
		.replace(/\{[^}]+\}/g, "1");
}

test("the sample of every query fits its schema: each read answers 200 with it", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	for (const { address, name, sample } of await takenParts(portal)) {
		if (name !== "query") {
			continue;
		}
		const query = new URLSearchParams(sample as Record<string, string>);
		const { status } = await portal.get(
			`${filled(address.address, "AP")}?${query}`,
		);

		assert.equal(status, 200, address.address);
	}
});

// On a portal with no project, so that each sample is checked and then
// refused for the project, and writes nothing; but the sample of a new
// project, which makes it.
test("the sample of every body fits its schema, which the address reads before anything else", async () => {
	const portal = new Portal();

	for (const { address, name, sample } of await takenParts(portal)) {
		if (name !== "body") {
			continue;
		}
		const path = filled(address.address, "NONE");
		const notFitting = await portal.post(path, []);
		const sent = await portal.post(path, sample as object);

		assert.match(notFitting.body.refusal, REFUSED_INPUT, address.address);
		assert.doesNotMatch(
			sent.body.refusal ?? "",
			REFUSED_INPUT,
			address.address,
		);
	}
});

test("a work item's body says what fits each field, which are needed, the words of its checks and its rules, and its sample is the address's own", async () => {
	const { body } = await takesAt("POST", "/api/projects/{project}/items");
	const sample = await sampleAt("POST", "/api/projects/{project}/items");

	assert.deepEqual(body, {
		fields: [
			{
				name: "kind",
				fits: "one of",
				values: ["feature", "defect", "task"],
				needed: true,
			},
			{
				name: "title",
				fits: "text, not empty",
				needed: true,
				rule: "a title is one line: write it without a line break",
			},
			{ name: "description", fits: "text", needed: true },
			{ name: "slice", fits: "whole number from 1", needed: false },
			{ name: "epic", fits: "whole number from 1", needed: false },
			{ name: "session", fits: "whole number from 1", needed: false },
			{ name: "claim", fits: "true or false", needed: false },
			{ name: "sessionName", fits: "text", needed: false },
		],
		rules: [
			"a claim needs the session that claims",
			"a name comes with a claim",
		],
	});
	assert.deepEqual(sample, {
		body: {
			kind: "feature",
			title: "text",
			description: "text",
			slice: 1,
			epic: 1,
			session: 1,
			claim: true,
			sessionName: "text",
		},
	});
});

test("the start of a handoff and the wait for an answer take an empty body", async () => {
	const handingOff = await takesAt(
		"POST",
		"/api/projects/{project}/sessions/{session}/handing-off",
	);
	const wait = await takesAt(
		"POST",
		"/api/projects/{project}/questions/{number}/wait",
	);

	const empty = { body: { fields: [], rules: [] } };
	assert.deepEqual(handingOff, empty);
	assert.deepEqual(wait, empty);
	assert.deepEqual(
		await sampleAt(
			"POST",
			"/api/projects/{project}/sessions/{session}/handing-off",
		),
		{ body: {} },
	);
});

test("a query's sample has each value as text", async () => {
	const takes = await takesAt("GET", "/api/projects/{project}/timeline");
	const sample = await sampleAt("GET", "/api/projects/{project}/timeline");

	assert.deepEqual(takes, {
		query: {
			fields: [
				{
					name: "minutes",
					fits: "one of",
					values: ["2", "5", "10", "30"],
					needed: false,
				},
			],
			rules: [],
		},
	});
	assert.deepEqual(sample, { query: { minutes: "2" } });
});

test("the search needs its text, and the query session is in no address's takes", async () => {
	const { query } = await takesAt("GET", "/api/projects/{project}/search");
	const parts = await takenParts(new Portal());

	assert.deepEqual(query?.fields[0], {
		name: "text",
		fits: "text",
		needed: true,
		rule: "a search text has at least one word",
	});
	assert.deepEqual(
		parts.filter(
			({ name, part }) =>
				name === "query" &&
				part.fields.some((field) => field.name === "session"),
		),
		[],
	);
});

test("a placing's sample is its example, since a made one names both a slice and an epic", async () => {
	const { body } = await takesAt(
		"POST",
		"/api/projects/{project}/items/{item}/place",
	);
	const sample = await sampleAt(
		"POST",
		"/api/projects/{project}/items/{item}/place",
	);

	assert.deepEqual(sample.body, { slice: 1, session: 1 });
	assert.deepEqual(body?.rules, [
		"a placing names one of slice and epic, and not both",
	]);
	assert.equal(body?.fields[0]?.fits, "whole number from 1, or null");
});

test("the fields of a list of objects are rows of their own after the list", async () => {
	const { body } = await takesAt(
		"POST",
		"/api/projects/{project}/sessions/{session}/handoff",
	);

	assert.deepEqual(
		body?.fields.map(({ name, needed }: FieldRow) => `${name} ${needed}`),
		[
			"done true",
			"left true",
			"learned true",
			"itemsDone true",
			"itemsDone[].item true",
			"itemsDone[].cause false",
			"itemsLeft true",
			"itemsLeft[].item true",
			"itemsLeft[].text true",
		],
	);
});

test("the worktree script's report lists the fields of its three shapes once, told apart by what", async () => {
	const { body } = await takesAt(
		"POST",
		"/api/projects/{project}/worktrees/reports",
	);

	assert.deepEqual(
		body?.fields.map(({ name, needed }: FieldRow) => `${name} ${needed}`),
		[
			"what true",
			"name true",
			"branch true",
			"folder false",
			"head false",
			"steps false",
			"session false",
			"from false",
			"to false",
		],
	);
	assert.deepEqual(body?.fields[0]?.values, [
		"made",
		"brought-up-to-date",
		"removed",
	]);
	assert.deepEqual(body?.rules, ["which fields are needed depends on what"]);
	const { body: sample } = await sampleAt(
		"POST",
		"/api/projects/{project}/worktrees/reports",
	);
	assert.deepEqual(sample, {
		what: "made",
		name: "text",
		branch: "text",
		folder: "/home/me/project",
		head: "4f2a9c1e8b7d6a5f3e2c1b0a9f8e7d6c5b4a3f2e",
		steps: "none",
		session: 1,
	});
});

test("an address that names nothing has no takes, nor has any address outside the API, the intake of telemetry among them", async () => {
	const portal = new Portal();

	const { body }: Answer = await portal.get("/addresses");

	const projects = body.api[0].addresses[0];
	assert.deepEqual(projects, {
		method: "GET",
		address: "/api/projects",
		what: "All projects.",
	});
	assert.deepEqual(
		body.others.filter((address: ListedAddress) => "takes" in address),
		[],
	);
	assert.ok(body.pages.every((page: object) => !("takes" in page)));
});

test("the intake of telemetry still reads the body it names", async () => {
	const portal = new Portal();

	const { status, body } = await portal.postLogs({ resourceLogs: [] });

	assert.equal(status, 200);
	assert.deepEqual(body, {});
});
