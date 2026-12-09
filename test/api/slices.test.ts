import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const SLICES = "/projects/AP/slices";
const ORDER = "/projects/AP/slice-order";

function slice(title: string, description = "") {
	return { title, description };
}

// The portal of portalWithTwoSessions, with the slices 1 to 3 of AP, created
// by an API caller.
async function portalWithThreeSlices(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second", "third"]) {
		await portal.post(SLICES, slice(`You see the ${name} thing`));
	}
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

async function orderOf(portal: Portal): Promise<number[]> {
	const { body } = await portal.get(SLICES);
	return body.slices.map((each: { number: number }) => each.number);
}

const bySessionOne = { kind: "session", session: 1 };

// How a slice with no work items stands.
const standingWithNoWorkItems = {
	state: "open",
	counts: { open: 0, started: 0, done: 0 },
};

test("creating a slice answers with the slice and its number", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(SLICES, slice("You see it", "What."));

	assert.deepEqual(answer, {
		status: 200,
		body: {
			slice: {
				number: 1,
				title: "You see it",
				description: "What.",
				...standingWithNoWorkItems,
			},
		},
	});
});

test("a slice created with a session is created by it, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	await portal.post(SLICES, { ...slice("You see it"), session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "slice-created", actor: bySessionOne },
	]);
});

test("a slice created without a session is created by an API caller", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	await portal.post(SLICES, slice("You see it"));

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "slice-created", actor: { kind: "api" } },
	]);
});

const MALFORMED_CREATIONS: ReadonlyArray<readonly [string, object]> = [
	["no title", { description: "" }],
	["no description", { title: "You see it" }],
	["an empty title", slice("")],
	["a title with a line break", slice("You see\nit")],
];

for (const [what, body] of MALFORMED_CREATIONS) {
	test(`a creation with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(SLICES, { ...body, session: 1 });

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("a slice cannot be created in a project that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/slices", slice("You see"));

	assert.equal(answer.status, 404);
});

test("the slices are read in their order", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(ORDER, { slices: [3, 1, 2] });

	const { body } = await portal.get(SLICES);

	assert.deepEqual(body.slices[0], {
		number: 3,
		title: "You see the third thing",
		description: "",
		...standingWithNoWorkItems,
	});
	assert.deepEqual(await orderOf(portal), [3, 1, 2]);
});

test("a project with no slices reads an empty list", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get(SLICES);

	assert.deepEqual(body.slices, []);
});

test("a slice is read with its history, in the shape a work item's has", async () => {
	const portal = await portalWithThreeSlices();
	portal.atMinute(5);
	await portal.post(`${SLICES}/2/edit`, { title: "You see more", session: 1 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.equal(body.slice.title, "You see more");
	assert.deepEqual(
		body.slice.history.map(
			({ at, actor, kind, details }: Record<string, unknown>) => ({
				at,
				actor,
				kind,
				details,
			}),
		),
		[
			{
				at: "2026-12-04T12:00:00Z",
				actor: { kind: "api" },
				kind: "slice-created",
				details: {
					slice: 2,
					sliceTitle: "You see more",
					title: "You see the second thing",
					description: "",
				},
			},
			{
				at: "2026-12-04T12:05:00Z",
				actor: bySessionOne,
				kind: "slice-edited",
				details: {
					slice: 2,
					sliceTitle: "You see more",
					title: "You see more",
				},
			},
		],
	);
});

for (const number of ["4", "0", "01", "x", "1.5"]) {
	test(`a slice "${number}" is not found`, async () => {
		const portal = await portalWithThreeSlices();

		const answer = await portal.get(`${SLICES}/${number}`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no slice/);
	});
}

test("a slice of a project that does not exist is an unknown project", async () => {
	const portal = await portalWithThreeSlices();

	const answer = await portal.get("/projects/NO/slices/x");

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /project/i);
	assert.doesNotMatch(answer.body.refusal, /slice/);
});

test("an edit answers with the slice as it is now, without its history", async () => {
	const portal = await portalWithThreeSlices();

	const answer = await portal.post(`${SLICES}/2/edit`, {
		description: "Changed.",
	});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			slice: {
				number: 2,
				title: "You see the second thing",
				description: "Changed.",
				...standingWithNoWorkItems,
			},
		},
	});
});

test("an edit with a session is made by it, after its sign of life", async () => {
	const portal = await portalWithThreeSlices();
	const before = await eventCount(portal);

	await portal.post(`${SLICES}/2/edit`, { title: "You see more", session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "slice-edited", actor: bySessionOne },
	]);
});

const MALFORMED_EDITS: ReadonlyArray<readonly [string, object]> = [
	["names neither title nor description", {}],
	["holds only unknown fields", { kind: "task" }],
	["has an empty title", { title: "" }],
	["has a title with a line break", { title: "You see\r\nmore" }],
];

for (const [what, body] of MALFORMED_EDITS) {
	test(`an edit that ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithThreeSlices();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(`${SLICES}/2/edit`, {
			...body,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("an edit in which nothing differs is answered, adds no edit and is still a sign of life", async () => {
	const portal = await portalWithThreeSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(`${SLICES}/2/edit`, {
		title: "You see the second thing",
		session: 1,
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

for (const number of ["4", "0", "x"]) {
	test(`an edit of slice "${number}" is refused as not found, after the sign of life`, async () => {
		const portal = await portalWithThreeSlices();
		const before = await eventCount(portal);

		const answer = await portal.post(`${SLICES}/${number}/edit`, {
			title: "You see",
			session: 1,
		});

		assert.equal(answer.status, 404);
		assert.deepEqual(await eventsSince(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}

test("setting the order answers with the slices in their new order", async () => {
	const portal = await portalWithThreeSlices();

	const answer = await portal.post(ORDER, { slices: [3, 1, 2] });

	assert.equal(answer.status, 200);
	assert.deepEqual(
		answer.body.slices.map((each: { number: number }) => each.number),
		[3, 1, 2],
	);
});

test("setting the order answers with the state and the counts of each slice", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });

	const answer = await portal.post(ORDER, { slices: [3, 1, 2] });

	assert.deepEqual(
		answer.body.slices.map(
			({ number, state, counts }: Record<string, unknown>) => ({
				number,
				state,
				counts,
			}),
		),
		[
			{ number: 3, ...standingWithNoWorkItems },
			{ number: 1, state: "open", counts: { open: 1, started: 0, done: 0 } },
			{ number: 2, ...standingWithNoWorkItems },
		],
	);
});

test("an order set with a session is set by it, after its sign of life", async () => {
	const portal = await portalWithThreeSlices();
	const before = await eventCount(portal);

	await portal.post(ORDER, { slices: [3, 1, 2], session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "slices-ordered", actor: bySessionOne },
	]);
});

const MALFORMED_ORDERS: ReadonlyArray<readonly [string, object]> = [
	["no list", {}],
	["a list of text", { slices: ["1", "2", "3"] }],
	["a number 0", { slices: [0, 1, 2, 3] }],
	["a number that is not whole", { slices: [1.5, 2, 3] }],
];

for (const [what, body] of MALFORMED_ORDERS) {
	test(`an order with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithThreeSlices();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(ORDER, { ...body, session: 1 });

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, /"slices/);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("an order that does not name every slice once is refused with its line, after the sign of life", async () => {
	const portal = await portalWithThreeSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(ORDER, { slices: [3, 3, 4], session: 1 });

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		"The order must name every slice of the project that is not archived, once. Left out: 1, 2. Named twice: 3. Not a slice: 4.",
	);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
	assert.deepEqual(await orderOf(portal), [1, 2, 3]);
});

test("an order that is the one the slices have adds no event and is still a sign of life", async () => {
	const portal = await portalWithThreeSlices();
	const before = await eventCount(portal);

	const answer = await portal.post(ORDER, { slices: [1, 2, 3], session: 1 });

	assert.equal(answer.status, 200);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a project with no slices takes the empty order", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(ORDER, { slices: [] });

	assert.deepEqual(answer, { status: 200, body: { slices: [] } });
});

test("the order of a project that does not exist is refused as not found", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/slice-order", { slices: [] });

	assert.equal(answer.status, 404);
});

test("a write naming a session the project does not have is refused as not found", async () => {
	const portal = await portalWithThreeSlices();

	const answer = await portal.post(`${SLICES}/1/edit`, {
		title: "You see",
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a write naming a session that has ended is refused", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(SLICES, {
		...slice("You see it"),
		session: 1,
	});

	assert.equal(answer.status, 409);
});

test("the activity's feed has the slices created, edited and put in order", async () => {
	const portal = await portalWithThreeSlices();
	await portal.post(`${SLICES}/1/edit`, {
		description: "Changed.",
		title: "You see more",
		session: 1,
	});
	await portal.post(ORDER, { slices: [2, 1, 3] });

	const { body } = await portal.get("/projects/AP/activity");

	const at = "2026-12-04T12:00:00Z";
	assert.deepEqual(body.feed.slice(0, 3), [
		{ at, what: "slices-ordered" },
		{
			at,
			what: "slice-edited",
			session: 1,
			slice: 1,
			sliceTitle: "You see more",
			changed: ["title", "description"],
		},
		{
			at,
			what: "slice-created",
			slice: 3,
			sliceTitle: "You see the third thing",
		},
	]);
});

for (const number of ["9", "0", "01", "x", "1.5"]) {
	test(`a slice "${number}" is not found`, async () => {
		const portal = await portalWithThreeSlices();

		const answer = await portal.get(`${SLICES}/${number}`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no slice/);
	});
}

test("an unknown slice's refusal names the project and the number, and says where the numbers are", async () => {
	const portal = await portalWithThreeSlices();

	const answer = await portal.get(`${SLICES}/9`);

	assert.equal(
		answer.body.refusal,
		"Project AP has no slice 9: list the project's slices for their numbers.",
	);
});

for (const number of ["9", "0", "x"]) {
	test(`an edit of slice "${number}" is refused as not found, after the sign of life`, async () => {
		const portal = await portalWithThreeSlices();
		const before = await eventCount(portal);

		const answer = await portal.post(`${SLICES}/${number}/edit`, {
			title: "New thing",
			session: 1,
		});

		assert.equal(answer.status, 404);
		assert.deepEqual(await eventsSince(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}
