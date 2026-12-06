import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyRowsOf } from "../pages/table-rows.ts";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const ORDER = "/projects/AP/order";

const bySessionOne = { kind: "session", session: 1 };
const byApiCaller = { kind: "api" };

// The portal of portalWithTwoSessions, with the open task AP-3 besides AP-1
// and AP-2.
async function portalWithThreeTasks(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	return portal;
}

// The events of AP, as kind, actor and, for an order, its details.
async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({
			kind,
			actor,
			details,
		}: {
			kind: string;
			actor: object;
			details: object;
		}) => (kind === "order-set" ? { kind, actor, details } : { kind, actor }),
	);
}

// The events added after the given ones.
async function eventsAfter(
	portal: Portal,
	before: readonly object[],
): Promise<object[]> {
	return (await eventsOf(portal)).slice(before.length);
}

function idsOf(items: readonly { id: string }[]): string[] {
	return items.map(({ id }) => id);
}

async function openOrderOf(portal: Portal): Promise<string[]> {
	const { body } = await portal.get("/projects/AP");
	return idsOf(body.openItems);
}

// What the address takes

const MALFORMED_BODIES: ReadonlyArray<readonly [string, object]> = [
	["no items", { session: 1 }],
	["items that are not a list", { items: "AP-1", session: 1 }],
	["an entry that is not text", { items: ["AP-1", 2], session: 1 }],
	["an entry of no character", { items: ["AP-1", ""], session: 1 }],
	["a session 0", { items: ["AP-2"], session: 0 }],
	["a session that is not whole", { items: ["AP-2"], session: 1.5 }],
	["a session as text", { items: ["AP-2"], session: "1" }],
];

for (const [what, body] of MALFORMED_BODIES) {
	test(`an order with ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithThreeTasks();
		const before = await eventsOf(portal);

		const answer = await portal.post(ORDER, body);

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventsOf(portal), before);
	});
}

test("the empty list is taken", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post(ORDER, { items: [] });

	assert.equal(answer.status, 200);
});

test("an order with a session is set by it, after its sign of life", async () => {
	const portal = await portalWithThreeTasks();
	const before = await eventsOf(portal);

	await portal.post(ORDER, { items: ["AP-3"], session: 1 });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "order-set", actor: bySessionOne, details: { items: ["AP-3"] } },
	]);
});

test("an order without a session is set by an API caller", async () => {
	const portal = await portalWithThreeTasks();
	const before = await eventsOf(portal);

	await portal.post(ORDER, { items: ["AP-3", "AP-2"] });

	assert.deepEqual(await eventsAfter(portal, before), [
		{
			kind: "order-set",
			actor: byApiCaller,
			details: { items: ["AP-3", "AP-2"] },
		},
	]);
});

test("a field the address does not know is ignored", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post(ORDER, { items: ["AP-3"], slice: 1 });

	assert.equal(answer.status, 200);
	assert.deepEqual(await openOrderOf(portal), ["AP-3", "AP-1", "AP-2"]);
});

// What it does

test("the work items named go first in the order given, and the others follow in theirs", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post(ORDER, { items: ["AP-3", "AP-2"] });

	assert.deepEqual(idsOf(answer.body.openItems), ["AP-3", "AP-2", "AP-1"]);
});

test("an order that does not fit is refused with 400 and its line, after the sign of life, and changes nothing", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	const before = await eventsOf(portal);

	const answer = await portal.post(ORDER, {
		items: ["AP-9", "AP-3", "AP-1", "AP-3"],
		session: 1,
	});

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		"The order must name open work items of the project, each once. Named twice: AP-3. Not open: AP-1. Not a work item: AP-9.",
	);
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
	assert.deepEqual(await openOrderOf(portal), ["AP-2", "AP-3"]);
});

test("an id is named in the refusal as it was sent, line break and all", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post(ORDER, { items: ["AP-1\nAP-2"] });

	assert.equal(
		answer.body.refusal,
		"The order must name open work items of the project, each once. Not a work item: AP-1\nAP-2.",
	);
});

test("an order that leaves the open work as it is adds no event, is answered as any other, and is still the session's sign of life", async () => {
	const portal = await portalWithThreeTasks();
	const before = await eventsOf(portal);

	const answer = await portal.post(ORDER, { items: ["AP-1"], session: 1 });

	assert.equal(answer.status, 200);
	assert.deepEqual(idsOf(answer.body.openItems), ["AP-1", "AP-2", "AP-3"]);
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

// Who may do it, and which refusal comes first

test("a session that holds a work item may set the order", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });

	const answer = await portal.post(ORDER, { items: ["AP-3"], session: 2 });

	assert.deepEqual(idsOf(answer.body.openItems), ["AP-3", "AP-2"]);
});

test("a body that does not fit is refused before a project that does not exist", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post("/projects/NO/order", { session: 1 });

	assert.equal(answer.status, 400);
});

test("a project that does not exist is refused with 404, before a session it does not have", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post("/projects/NO/order", {
		items: ["NO-1"],
		session: 9,
	});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no project with the key NO/);
});

test("a session that is not one of the project is refused with 404, before an order that does not fit", async () => {
	const portal = await portalWithThreeTasks();

	const answer = await portal.post(ORDER, { items: ["AP-9"], session: 9 });

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /no session 9/);
});

test("a session that has ended is refused with 409, before an order that does not fit, and records nothing", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventsOf(portal);

	const answer = await portal.post(ORDER, { items: ["AP-9"], session: 1 });

	assert.equal(answer.status, 409);
	assert.deepEqual(await eventsOf(portal), before);
});

// What it answers

test("the answer has every open work item in its order, with its kind, its title and its slice when it is in one", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post("/projects/AP/slices", {
		title: "You see it",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-2/place", { slice: 1 });

	const answer = await portal.post(ORDER, { items: ["AP-2"] });

	assert.deepEqual(answer, {
		status: 200,
		body: {
			openItems: [
				{ id: "AP-2", kind: "task", title: "The second task", slice: 1 },
				{ id: "AP-1", kind: "task", title: "The first task" },
				{ id: "AP-3", kind: "task", title: "The third task" },
			],
		},
	});
});

test("the project then has its open items in the order set", async () => {
	const portal = await portalWithThreeTasks();

	await portal.post(ORDER, { items: ["AP-3", "AP-2"] });

	assert.deepEqual(await openOrderOf(portal), ["AP-3", "AP-2", "AP-1"]);
});

// Where the order is read

// The portal of portalWithTwoSessions, with the tasks AP-1 to AP-8. AP-3 and
// AP-4 are done, in that order, AP-1 is held by session 1 and AP-2 by session
// 2, AP-5 and AP-6 are in slice 1, and AP-7 and AP-8 in epic 1. The order was
// set to the reverse of all eight before any was claimed.
async function portalWithEveryListAfterAReversedOrder(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (let created = 3; created <= 8; created++) {
		await portal.post("/projects/AP/items", task(`Task ${created}`));
	}
	await portal.post("/projects/AP/slices", { title: "A", description: "" });
	await portal.post("/projects/AP/epics", { title: "B", description: "" });
	await placeAll(portal, ["AP-5", "AP-6"], { slice: 1 });
	await placeAll(portal, ["AP-7", "AP-8"], { epic: 1 });
	const reversed = ["AP-8", "AP-7", "AP-6", "AP-5", "AP-4", "AP-3"];
	await portal.post(ORDER, { items: [...reversed, "AP-2", "AP-1"] });
	for (const item of ["AP-3", "AP-4"]) {
		await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
		await portal.post(`/projects/AP/items/${item}/finish`, { session: 1 });
	}
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	return portal;
}

async function placeAll(
	portal: Portal,
	items: readonly string[],
	placing: object,
): Promise<void> {
	for (const item of items) {
		await portal.post(`/projects/AP/items/${item}/place`, placing);
	}
}

test("the open work is in the order set, after its first work items left it", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	assert.deepEqual(await openOrderOf(portal), ["AP-8", "AP-7", "AP-6", "AP-5"]);
});

test("the started work items stay in the order created", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(idsOf(body.startedItems), ["AP-1", "AP-2"]);
});

test("the recently done work items stay newest first", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(idsOf(body.recentlyDone), ["AP-4", "AP-3"]);
});

test("every work item of the project stays in the order created", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	const { body } = await portal.get("/projects/AP/items");

	assert.deepEqual(idsOf(body.items), [
		"AP-1",
		"AP-2",
		"AP-3",
		"AP-4",
		"AP-5",
		"AP-6",
		"AP-7",
		"AP-8",
	]);
});

test("the work items of a slice stay in the order created", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	const { body } = await portal.get("/projects/AP/slices/1");

	assert.deepEqual(idsOf(body.items), ["AP-5", "AP-6"]);
});

test("the work items of an epic stay in the order created", async () => {
	const portal = await portalWithEveryListAfterAReversedOrder();

	const { body } = await portal.get("/projects/AP/epics/1");

	assert.deepEqual(idsOf(body.items), ["AP-7", "AP-8"]);
});

// The feed, on a real answer

test("the activity's feed has the order set, with its work items and its session, and no work item of its own", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post(ORDER, { items: ["AP-3", "AP-2"], session: 1 });

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "order-set",
		session: 1,
		items: ["AP-3", "AP-2"],
	});
});

test("the Activity page reads the order set from what the activity address answers", async () => {
	const portal = await portalWithThreeTasks();
	await portal.post(ORDER, { items: ["AP-3", "AP-2"], session: 1 });

	const { text } = await portal.getPage("/projects/AP/activity");

	const [newestRow] =
		text.match(/<tr class="strip-[a-z]+"><td class="time">.*<\/tr>/) ?? [];
	assert.deepEqual(bodyRowsOf(`<tbody>${newestRow}</tbody>`), [
		["12:00:00", "session 1", "change put 2 work items first in the open work"],
	]);
	assert.match(
		newestRow ?? "",
		/<span class="mark grey">change<\/span> put 2 work items first/,
	);
});
