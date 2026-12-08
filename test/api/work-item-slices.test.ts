import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const ITEMS = "/projects/AP/items";
const SLICES = "/projects/AP/slices";

function placeAddress(item: string): string {
	return `${ITEMS}/${item}/place`;
}

// The portal of portalWithTwoSessions, with the slices 1 to 3 of AP and the
// slice 1 of XY, created by an API caller.
async function portalWithSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second", "third"]) {
		await portal.post(SLICES, {
			title: `You see the ${name} thing`,
			description: "",
		});
	}
	await portal.post("/projects/XY/slices", {
		title: "You see another thing",
		description: "",
	});
	return portal;
}

// The events of AP added since the given count, as kind and actor.
async function eventsSince(
	portal: Portal,
	count: number,
): Promise<{ kind: string; actor: object }[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events
		.slice(count)
		.map(({ kind, actor }: { kind: string; actor: object }) => ({
			kind,
			actor,
		}));
}

async function eventCount(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

const bySessionOne = { kind: "session", session: 1 };
const byApi = { kind: "api" };

test("a placing answers with the work item as an edit answers it, in its slice", async () => {
	const portal = await portalWithSlices();

	const answer = await portal.post(placeAddress("AP-1"), { slice: 2 });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-1",
				kind: "task",
				title: "The first task",
				description: "",
				status: "open",
				slice: 2,
			},
		},
	});
});

test("a placing with a session is made by it, after its sign of life", async () => {
	const portal = await portalWithSlices();
	const before = await eventCount(portal);

	await portal.post(placeAddress("AP-1"), { slice: 2, session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-placed", actor: bySessionOne },
	]);
});

test("a placing with a slice of null takes the work item out of its slice", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });

	const answer = await portal.post(placeAddress("AP-1"), { slice: null });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.slice, undefined);
	const { body } = await portal.get("/projects/AP/events");
	assert.deepEqual(body.events.at(-1).details, { item: "AP-1", from: 2 });
});

test("a placing in which nothing changes adds no placing and is still a sign of life", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	const before = await eventCount(portal);

	const answer = await portal.post(placeAddress("AP-1"), {
		slice: 2,
		session: 1,
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a done work item can be placed, and stays done", async () => {
	const portal = await portalWithSlices();
	await portal.post(`${ITEMS}/AP-1/claim`, { session: 1 });
	await portal.post(`${ITEMS}/AP-1/finish`, { session: 1 });

	const answer = await portal.post(placeAddress("AP-1"), { slice: 2 });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "done");
});

const MALFORMED_PLACINGS: ReadonlyArray<readonly [string, object]> = [
	["no slice", {}],
	["a slice of 0", { slice: 0 }],
	["a slice that is text", { slice: "2" }],
	["a slice that is not whole", { slice: 1.5 }],
];

for (const [what, body] of MALFORMED_PLACINGS) {
	test(`a placing with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithSlices();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(placeAddress("AP-1"), {
			...body,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("a placing of a work item that does not exist is refused before the slice is looked for", async () => {
	const portal = await portalWithSlices();

	const answer = await portal.post(placeAddress("AP-9"), { slice: 9 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /AP-9/);
	assert.doesNotMatch(answer.body.refusal, /slice/);
});

test("a placing of a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithSlices();

	const answer = await portal.post(placeAddress("XY-1"), { slice: 1 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /XY-1/);
});

test("a placing in a slice the project does not have is refused after the sign of life, and records no placing", async () => {
	const portal = await portalWithSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(placeAddress("AP-1"), {
		slice: 4,
		session: 1,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /slice/);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a placing naming a session the project does not have is refused as not found", async () => {
	const portal = await portalWithSlices();

	const answer = await portal.post(placeAddress("AP-1"), {
		slice: 2,
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a placing naming a session that has ended is refused", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(placeAddress("AP-1"), {
		slice: 2,
		session: 1,
	});

	assert.equal(answer.status, 409);
});

test("a work item created in a slice is in it, by its creation and then its placing", async () => {
	const portal = await portalWithSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(ITEMS, { ...task("A task"), slice: 2 });

	assert.equal(answer.body.item.slice, 2);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "item-created", actor: byApi },
		{ kind: "item-placed", actor: byApi },
	]);
});

test("a work item created and claimed in a slice is created, placed and claimed, in that order", async () => {
	const portal = await portalWithSlices();
	const before = await eventCount(portal);

	await portal.post(ITEMS, {
		...task("A task"),
		slice: 2,
		session: 1,
		claim: true,
	});

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-created", actor: bySessionOne },
		{ kind: "item-placed", actor: bySessionOne },
		{ kind: "item-claimed", actor: bySessionOne },
	]);
});

for (const [what, slice] of [
	["null", null],
	["0", 0],
] as const) {
	test(`a creation with a slice of ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithSlices();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(ITEMS, {
			...task("A task"),
			slice,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("a creation in a slice the project does not have is refused after the sign of life, and creates nothing", async () => {
	const portal = await portalWithSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		slice: 4,
		session: 1,
		claim: true,
	});

	assert.equal(answer.status, 404);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a creation that claims is refused for its ended session before its slice is looked for", async () => {
	const portal = await portalWithSlices();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		slice: 4,
		session: 1,
		claim: true,
	});

	assert.equal(answer.status, 409);
});

test("a work item is read with the number and the title of its slice beside it", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal(body.item.slice, 2);
	assert.deepEqual(body.slice, {
		number: 2,
		title: "You see the second thing",
	});
});

test("a work item in no slice is read without a slice", async () => {
	const portal = await portalWithSlices();

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal("slice" in body, false);
	assert.equal("slice" in body.item, false);
});

test("a work item's history has its placings", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.deepEqual(body.history.at(-1).details, {
		item: "AP-1",
		slice: 2,
		sliceTitle: "You see the second thing",
	});
});

test("a work item's history titles both ends of a move between slices and a taking out", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	await portal.post(placeAddress("AP-1"), { slice: 3 });
	await portal.post(placeAddress("AP-1"), { slice: null });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.deepEqual(
		body.history.slice(-2).map((event: { details: object }) => event.details),
		[
			{
				item: "AP-1",
				slice: 3,
				sliceTitle: "You see the third thing",
				from: 2,
				fromTitle: "You see the second thing",
			},
			{ item: "AP-1", from: 3, fromTitle: "You see the third thing" },
		],
	);
});

test("a slice's title in a history is the one of its own project", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 1 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal(
		body.history.at(-1).details.sliceTitle,
		"You see the first thing",
	);
});

test("the work items of a list have their slice", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-2"), { slice: 3 });

	const { body } = await portal.get(ITEMS);

	assert.deepEqual(
		body.items.map((item: { slice?: number }) => item.slice),
		[undefined, 3],
	);
});

test("a slice is read with its state, its counts and its work items", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-2"), { slice: 2 });
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	await portal.post(`${ITEMS}/AP-2/claim`, { session: 1 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.equal(body.slice.state, "under-way");
	assert.deepEqual(body.slice.counts, { open: 1, started: 1, done: 0 });
	assert.deepEqual(
		body.items.map((item: { id: string; status: string }) => [
			item.id,
			item.status,
		]),
		[
			["AP-1", "open"],
			["AP-2", "started"],
		],
	);
});

test("a slice's history has the placings that name it", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	await portal.post(placeAddress("AP-1"), { slice: 3 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(
		body.slice.history.map((event: { kind: string }) => event.kind),
		["slice-created", "item-placed", "item-placed"],
	);
});

test("the slices are read with their states and counts", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 3 });
	await portal.post(`${ITEMS}/AP-1/claim`, { session: 1 });
	await portal.post(`${ITEMS}/AP-1/finish`, { session: 1 });

	const { body } = await portal.get(SLICES);

	assert.deepEqual(
		body.slices.map(({ state, counts }: Record<string, unknown>) => ({
			state,
			counts,
		})),
		[
			{ state: "open", counts: { open: 0, started: 0, done: 0 } },
			{ state: "open", counts: { open: 0, started: 0, done: 0 } },
			{ state: "to-be-checked", counts: { open: 0, started: 0, done: 1 } },
		],
	);
});

test("the answer of a slice's edit has its state and its counts", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2 });

	const answer = await portal.post(`${SLICES}/2/edit`, { title: "You see" });

	assert.equal(answer.body.slice.state, "open");
	assert.deepEqual(answer.body.slice.counts, { open: 1, started: 0, done: 0 });
});

test("the activity's feed has the placings, with the slice placed in and the slice left", async () => {
	const portal = await portalWithSlices();
	await portal.post(placeAddress("AP-1"), { slice: 2, session: 1 });
	await portal.post(placeAddress("AP-1"), { slice: 3 });
	await portal.post(placeAddress("AP-1"), { slice: null });

	const { body } = await portal.get("/projects/AP/activity");

	const at = "2026-12-04T12:00:00Z";
	assert.deepEqual(body.feed.slice(0, 3), [
		{
			at,
			what: "item-placed",
			item: "AP-1",
			itemTitle: "The first task",
			from: 3,
			fromTitle: "You see the third thing",
		},
		{
			at,
			what: "item-placed",
			item: "AP-1",
			itemTitle: "The first task",
			slice: 3,
			sliceTitle: "You see the third thing",
			from: 2,
			fromTitle: "You see the second thing",
		},
		{
			at,
			what: "item-placed",
			item: "AP-1",
			itemTitle: "The first task",
			slice: 2,
			sliceTitle: "You see the second thing",
			session: 1,
		},
	]);
});
