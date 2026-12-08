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
const EPICS = "/projects/AP/epics";
const SLICES = "/projects/AP/slices";
const ONE_OF_SLICE_AND_EPIC =
	"a placing names one of slice and epic, and not both";

function placeAddress(item: string): string {
	return `${ITEMS}/${item}/place`;
}

// The portal of portalWithTwoSessions, with the epics 1 to 3 and the slices 1
// to 3 of AP, and the epic 1 of XY, created by an API caller.
async function portalWithEpics(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const name of ["first", "second", "third"]) {
		await portal.post(EPICS, { title: `The ${name} purpose`, description: "" });
		await portal.post(SLICES, {
			title: `You see the ${name} thing`,
			description: "",
		});
	}
	await portal.post("/projects/XY/epics", {
		title: "Another purpose",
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

async function lastEventDetails(portal: Portal): Promise<object> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.at(-1).details;
}

async function finish(portal: Portal, item: string): Promise<void> {
	await portal.post(`${ITEMS}/${item}/claim`, { session: 1 });
	await portal.post(`${ITEMS}/${item}/finish`, { session: 1 });
}

const bySessionOne = { kind: "session", session: 1 };
const byApi = { kind: "api" };

test("a placing in an epic answers with the work item as an edit answers it, in its epic", async () => {
	const portal = await portalWithEpics();

	const answer = await portal.post(placeAddress("AP-1"), { epic: 2 });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-1",
				kind: "task",
				title: "The first task",
				description: "",
				status: "open",
				epic: 2,
			},
		},
	});
});

test("a placing in an epic with a session is made by it, after its sign of life", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	await portal.post(placeAddress("AP-1"), { epic: 2, session: 1 });

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-placed-in-epic", actor: bySessionOne },
	]);
	assert.deepEqual(await lastEventDetails(portal), { item: "AP-1", epic: 2 });
});

test("a placing in another epic records the epic left", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const answer = await portal.post(placeAddress("AP-1"), { epic: 3 });

	assert.equal(answer.body.item.epic, 3);
	assert.deepEqual(await lastEventDetails(portal), {
		item: "AP-1",
		epic: 3,
		from: 2,
	});
});

test("a placing with an epic of null takes the work item out of its epic", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const answer = await portal.post(placeAddress("AP-1"), { epic: null });

	assert.equal(answer.status, 200);
	assert.equal("epic" in answer.body.item, false);
	assert.deepEqual(await lastEventDetails(portal), { item: "AP-1", from: 2 });
});

for (const [what, epic] of [
	["the epic it is in", 2],
	["no epic when it is in none", null],
] as const) {
	test(`a placing in ${what} adds no placing and is still a sign of life`, async () => {
		const portal = await portalWithEpics();
		await portal.post(placeAddress("AP-1"), { epic: 2 });
		await portal.post(placeAddress("AP-2"), { slice: 2 });
		const item = epic === null ? "AP-2" : "AP-1";
		const before = await eventCount(portal);

		const answer = await portal.post(placeAddress(item), { epic, session: 1 });

		assert.equal(answer.status, 200);
		assert.deepEqual(await eventsSince(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});
}

test("a placing in an epic leaves the work item in its slice, and a placing in a slice leaves it in its epic", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { slice: 3 });
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const answer = await portal.post(placeAddress("AP-1"), { slice: 1 });

	assert.equal(answer.body.item.slice, 1);
	assert.equal(answer.body.item.epic, 2);
});

test("a done work item can be placed in an epic, and stays done", async () => {
	const portal = await portalWithEpics();
	await finish(portal, "AP-1");

	const answer = await portal.post(placeAddress("AP-1"), { epic: 2 });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "done");
});

const MALFORMED_PLACINGS: ReadonlyArray<readonly [string, object]> = [
	["neither slice nor epic", {}],
	["both slice and epic", { slice: 2, epic: 2 }],
	["a slice of null and an epic", { slice: null, epic: 2 }],
	["a slice and an epic of null", { slice: 2, epic: null }],
	["an epic of 0", { epic: 0 }],
	["an epic that is text", { epic: "2" }],
	["an epic that is not whole", { epic: 1.5 }],
];

for (const [what, body] of MALFORMED_PLACINGS) {
	test(`a placing with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithEpics();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(placeAddress("AP-1"), {
			...body,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

for (const [what, body] of [
	["both", { slice: 2, epic: 2 }],
	["neither", {}],
] as const) {
	test(`the refusal of a placing that names ${what} of slice and epic says it names one of them`, async () => {
		const portal = await portalWithEpics();

		const answer = await portal.post(placeAddress("AP-1"), body);

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, new RegExp(ONE_OF_SLICE_AND_EPIC));
	});
}

test("a placing in an epic of a work item that does not exist is refused before the epic is looked for", async () => {
	const portal = await portalWithEpics();

	const answer = await portal.post(placeAddress("AP-9"), { epic: 9 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /AP-9/);
	assert.doesNotMatch(answer.body.refusal, /epic/);
});

test("a placing in an epic of a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithEpics();

	const answer = await portal.post(placeAddress("XY-1"), { epic: 1 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /XY-1/);
});

test("a placing in an epic the project does not have is refused after the sign of life, and records no placing", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	const answer = await portal.post(placeAddress("AP-1"), {
		epic: 4,
		session: 1,
	});

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"Project AP has no epic 4: list the project's epics for their numbers.",
	);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a placing in an epic naming a session the project does not have is refused as not found", async () => {
	const portal = await portalWithEpics();

	const answer = await portal.post(placeAddress("AP-1"), {
		epic: 2,
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a placing in an epic naming a session that has ended is refused, and records nothing", async () => {
	const portal = await portalWithEpics();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventCount(portal);

	const answer = await portal.post(placeAddress("AP-1"), {
		epic: 2,
		session: 1,
	});

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventsSince(portal, before), []);
});

test("a work item created in an epic is in it, by its creation and then its placing", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	const answer = await portal.post(ITEMS, { ...task("A task"), epic: 2 });

	assert.equal(answer.body.item.epic, 2);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "item-created", actor: byApi },
		{ kind: "item-placed-in-epic", actor: byApi },
	]);
});

test("a work item created in a slice and an epic is created, placed in the slice and placed in the epic, in that order", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		slice: 3,
		epic: 2,
	});

	assert.equal(answer.body.item.slice, 3);
	assert.equal(answer.body.item.epic, 2);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "item-created", actor: byApi },
		{ kind: "item-placed", actor: byApi },
		{ kind: "item-placed-in-epic", actor: byApi },
	]);
});

test("a work item created and claimed in an epic is created, placed and claimed, in that order", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	await portal.post(ITEMS, {
		...task("A task"),
		epic: 2,
		session: 1,
		claim: true,
	});

	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-created", actor: bySessionOne },
		{ kind: "item-placed-in-epic", actor: bySessionOne },
		{ kind: "item-claimed", actor: bySessionOne },
	]);
});

for (const [what, epic] of [
	["null", null],
	["0", 0],
	["text", "2"],
] as const) {
	test(`a creation with an epic of ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithEpics();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(ITEMS, {
			...task("A task"),
			epic,
			session: 1,
		});

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("a creation in a slice the project has and an epic it does not have is refused after the sign of life, and creates, places and claims nothing", async () => {
	const portal = await portalWithEpics();
	const before = await eventCount(portal);

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		slice: 2,
		epic: 4,
		session: 1,
		claim: true,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no epic 4/);
	assert.deepEqual(await eventsSince(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a creation in a slice and an epic the project has neither of is refused for its slice", async () => {
	const portal = await portalWithEpics();

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		slice: 4,
		epic: 4,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no slice 4/);
});

test("a creation that claims is refused for its ended session before its epic is looked for", async () => {
	const portal = await portalWithEpics();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	const answer = await portal.post(ITEMS, {
		...task("A task"),
		epic: 4,
		session: 1,
		claim: true,
	});

	assert.equal(answer.status, 409);
});

test("a work item is read with the number and the title of its epic beside it", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal(body.item.epic, 2);
	assert.deepEqual(body.epic, { number: 2, title: "The second purpose" });
});

test("a work item in a slice and an epic is read with both beside it", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });
	await portal.post(placeAddress("AP-1"), { slice: 3 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.deepEqual(Object.keys(body).slice(0, 4), [
		"asOf",
		"item",
		"slice",
		"epic",
	]);
	assert.deepEqual(body.slice, { number: 3, title: "You see the third thing" });
	assert.deepEqual(body.epic, { number: 2, title: "The second purpose" });
});

test("a work item in no epic is read without an epic", async () => {
	const portal = await portalWithEpics();

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal("epic" in body, false);
	assert.equal("epic" in body.item, false);
});

test("a work item's history has its placings in epics", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal(body.history.at(-1).kind, "item-placed-in-epic");
	assert.deepEqual(body.history.at(-1).details, {
		item: "AP-1",
		epic: 2,
		epicTitle: "The second purpose",
	});
});

test("a work item's history titles both ends of a move between epics and a taking out", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });
	await portal.post(placeAddress("AP-1"), { epic: 3 });
	await portal.post(placeAddress("AP-1"), { epic: null });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.deepEqual(
		body.history.slice(-2).map((event: { details: object }) => event.details),
		[
			{
				item: "AP-1",
				epic: 3,
				epicTitle: "The third purpose",
				from: 2,
				fromTitle: "The second purpose",
			},
			{ item: "AP-1", from: 3, fromTitle: "The third purpose" },
		],
	);
});

test("an epic's title in a history is the one of its own project", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 1 });

	const { body } = await portal.get(`${ITEMS}/AP-1`);

	assert.equal(body.history.at(-1).details.epicTitle, "The first purpose");
});

test("the work items of a list have their epic", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-2"), { epic: 3 });

	const { body } = await portal.get(ITEMS);

	assert.deepEqual(
		body.items.map((item: { epic?: number }) => item.epic),
		[undefined, 3],
	);
});

test("an epic is read with its state, its counts and its work items, each whole with its slice", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-2"), { epic: 2 });
	await portal.post(placeAddress("AP-1"), { epic: 2 });
	await portal.post(placeAddress("AP-1"), { slice: 3 });
	await portal.post(`${ITEMS}/AP-2/claim`, { session: 1 });

	const { body } = await portal.get(`${EPICS}/2`);

	assert.equal(body.epic.state, "under-way");
	assert.deepEqual(body.epic.counts, { open: 1, started: 1, done: 0 });
	assert.deepEqual(body.items, [
		{
			id: "AP-1",
			kind: "task",
			title: "The first task",
			description: "",
			status: "open",
			slice: 3,
			epic: 2,
		},
		{
			id: "AP-2",
			kind: "task",
			title: "The second task",
			description: "",
			status: "started",
			epic: 2,
		},
	]);
});

test("an epic's history has the placings that name it, and not those of the slice of its number", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });
	await portal.post(placeAddress("AP-2"), { slice: 2 });
	await portal.post(placeAddress("AP-1"), { epic: 3 });

	const { body } = await portal.get(`${EPICS}/2`);

	assert.deepEqual(
		body.epic.history.map((event: { kind: string }) => event.kind),
		["epic-created", "item-placed-in-epic", "item-placed-in-epic"],
	);
});

test("the epics are read with their states and counts", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 3 });
	await finish(portal, "AP-1");

	const { body } = await portal.get(EPICS);

	assert.deepEqual(
		body.epics.map(({ state, counts }: Record<string, unknown>) => ({
			state,
			counts,
		})),
		[
			{ state: "open", counts: { open: 0, started: 0, done: 0 } },
			{ state: "open", counts: { open: 0, started: 0, done: 0 } },
			{ state: "all-done", counts: { open: 0, started: 0, done: 1 } },
		],
	);
});

test("the answer of an epic's edit has its state and its counts", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2 });

	const answer = await portal.post(`${EPICS}/2/edit`, { title: "A purpose" });

	assert.equal(answer.body.epic.state, "open");
	assert.deepEqual(answer.body.epic.counts, { open: 1, started: 0, done: 0 });
});

test("the activity's feed has the placings in epics, with the epic placed in and the epic left", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { epic: 2, session: 1 });
	await portal.post(placeAddress("AP-1"), { epic: 3 });
	await portal.post(placeAddress("AP-1"), { epic: null });

	const { body } = await portal.get("/projects/AP/activity");

	const at = "2026-12-04T12:00:00Z";
	assert.deepEqual(body.feed.slice(0, 3), [
		{
			at,
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "The first task",
			from: 3,
			fromTitle: "The third purpose",
		},
		{
			at,
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "The first task",
			epic: 3,
			epicTitle: "The third purpose",
			from: 2,
			fromTitle: "The second purpose",
		},
		{
			at,
			what: "item-placed-in-epic",
			item: "AP-1",
			itemTitle: "The first task",
			epic: 2,
			epicTitle: "The second purpose",
			session: 1,
		},
	]);
});

test("a slice's history has no placing in the epic of its number", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	await portal.post(placeAddress("AP-2"), { epic: 2 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(
		body.slice.history.map((event: { kind: string }) => event.kind),
		["slice-created", "item-placed"],
	);
});

test("a slice's work items have the epic of one that is in an epic", async () => {
	const portal = await portalWithEpics();
	await portal.post(placeAddress("AP-1"), { slice: 2 });
	await portal.post(placeAddress("AP-2"), { slice: 2 });
	await portal.post(placeAddress("AP-1"), { epic: 3 });

	const { body } = await portal.get(`${SLICES}/2`);

	assert.deepEqual(
		body.items.map(({ id, epic }: { id: string; epic?: number }) => [id, epic]),
		[
			["AP-1", 3],
			["AP-2", undefined],
		],
	);
});

test("the work items of a project's answer have no epic", async () => {
	const portal = await portalWithEpics();
	await portal.post(ITEMS, task("A third task"));
	for (const item of ["AP-1", "AP-2", "AP-3"]) {
		await portal.post(placeAddress(item), { epic: 2 });
	}
	await portal.post(`${ITEMS}/AP-2/claim`, { session: 1 });
	await finish(portal, "AP-3");

	const { body } = await portal.get("/projects/AP");

	const items = [...body.startedItems, ...body.openItems, ...body.recentlyDone];
	assert.deepEqual(items.map(({ id }: { id: string }) => id).toSorted(), [
		"AP-1",
		"AP-2",
		"AP-3",
	]);
	assert.equal(
		items.some((item: object) => "epic" in item),
		false,
	);
});

test("a work item another session holds can be placed in an epic, and stays held by it with its notes and its texts", async () => {
	const portal = await portalWithEpics();
	await portal.post(`${ITEMS}/AP-1/claim`, { session: 1 });
	await portal.post(`${ITEMS}/AP-1/note`, { text: "A note.", session: 1 });
	const before = (await portal.get(`${ITEMS}/AP-1`)).body;

	const answer = await portal.post(placeAddress("AP-1"), {
		epic: 2,
		session: 2,
	});

	assert.equal(answer.status, 200);
	const after = (await portal.get(`${ITEMS}/AP-1`)).body;
	assert.deepEqual(after.item, { ...before.item, epic: 2 });
	assert.deepEqual(after.notes, before.notes);
	assert.deepEqual(after.claims, before.claims);
	const { body } = await portal.get("/projects/AP");
	assert.deepEqual(
		body.startedItems.map(({ id, heldBy }: Record<string, unknown>) => [
			id,
			heldBy,
		]),
		[["AP-1", 1]],
	);
});
