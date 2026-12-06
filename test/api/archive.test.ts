import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";

const ARCHIVE_AP_1 = "/projects/AP/items/AP-1/archive";
const RESTORE_AP_1 = "/projects/AP/items/AP-1/restore";

const bySessionOne = { kind: "session", session: 1 };
const byApiCaller = { kind: "api" };

const ADDRESSES = [
	{ name: "the archive", action: "archive" },
	{ name: "the bringing back", action: "restore" },
] as const;

function pathOf(action: string, item = "AP-1", project = "AP"): string {
	return `/projects/${project}/items/${item}/${action}`;
}

// The events of AP, as kind and actor.
async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({ kind, actor }: { kind: string; actor: object }) => ({
			kind,
			actor,
		}),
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

async function archive(portal: Portal, item: string): Promise<void> {
	await portal.post(pathOf("archive", item), {});
}

// What the two addresses take and do

test("an archive answers with the work item alone, with the status archived", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(ARCHIVE_AP_1, {});

	assert.deepEqual(answer, {
		status: 200,
		body: {
			item: {
				id: "AP-1",
				kind: "task",
				title: "The first task",
				description: "",
				status: "archived",
			},
		},
	});
});

test("a bringing back answers with the work item alone, open when it was never claimed", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const answer = await portal.post(RESTORE_AP_1, {});

	assert.equal(answer.status, 200);
	assert.deepEqual(Object.keys(answer.body), ["item"]);
	assert.equal(answer.body.item.status, "open");
});

test("a work item brought back is started when it was claimed before", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await archive(portal, "AP-1");

	const answer = await portal.post(RESTORE_AP_1, {});

	assert.equal(answer.body.item.status, "started");
});

test("an archive with a session is done by it, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventsOf(portal);

	await portal.post(ARCHIVE_AP_1, { session: 1 });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-archived", actor: bySessionOne },
	]);
});

test("a bringing back with a session is done by it, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	const before = await eventsOf(portal);

	await portal.post(RESTORE_AP_1, { session: 1 });

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
		{ kind: "item-restored", actor: bySessionOne },
	]);
});

test("an archive without a session is done by an API caller", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventsOf(portal);

	await portal.post(ARCHIVE_AP_1, {});

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "item-archived", actor: byApiCaller },
	]);
});

test("a bringing back without a session is done by an API caller", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	const before = await eventsOf(portal);

	await portal.post(RESTORE_AP_1, {});

	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "item-restored", actor: byApiCaller },
	]);
});

const MALFORMED_BODIES: ReadonlyArray<readonly [string, object]> = [
	["a session 0", { session: 0 }],
	["a session that is not whole", { session: 1.5 }],
	["a session as text", { session: "1" }],
];

for (const { name, action } of ADDRESSES) {
	for (const [what, body] of MALFORMED_BODIES) {
		test(`${name} with ${what} is refused with 400, before the sign of life`, async () => {
			const portal = await portalWithTwoSessions();
			await archive(portal, "AP-2");
			const before = await eventsOf(portal);

			const answer = await portal.post(pathOf(action, "AP-2"), body);

			assert.equal(answer.status, 400);
			assert.deepEqual(await eventsOf(portal), before);
		});
	}
}

test("a field the address does not know is ignored", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(ARCHIVE_AP_1, { status: "done" });

	assert.equal(answer.body.item.status, "archived");
});

// What is archived, and what is refused

test("a started work item that no session holds is archived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	const answer = await portal.post(ARCHIVE_AP_1, { session: 2 });

	assert.equal(answer.body.item.status, "archived");
});

test("a held work item is refused with 409 and its line, after the sign of life, the holder's own call included", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	const before = await eventsOf(portal);

	const answer = await portal.post(ARCHIVE_AP_1, { session: 1 });

	assert.deepEqual(answer, {
		status: 409,
		body: {
			refusal:
				"Work item AP-1 is held by session 1: it can be archived when no session holds it.",
		},
	});
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a done work item is refused with 409 and its line", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const answer = await portal.post(ARCHIVE_AP_1, {});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Work item AP-1 is done: done work is not archived.",
	);
});

test("a dead session that asks to archive the work item it held gets it back first, and is refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(31);

	const answer = await portal.post(ARCHIVE_AP_1, { session: 1 });

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /held by session 1/);
	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: true });
});

test("a work item whose claim lapsed with a dead session is archived, and the session does not get it back", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(31);
	await portal.post(ARCHIVE_AP_1, { session: 2 });

	const answer = await portal.post("/projects/AP/items/AP-2/note", {
		text: "Back.",
		session: 1,
	});

	assert.deepEqual(answer.body.cameBack, { item: "AP-1", regained: false });
});

test("a work item that is archived already adds no event, is answered as any other, and is still the session's sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	const before = await eventsOf(portal);

	const answer = await portal.post(ARCHIVE_AP_1, { session: 1 });

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "archived");
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a work item that is not archived, a done one too, is brought back by adding no event, and is still the session's sign of life", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-2/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-2/finish", { session: 2 });
	const before = await eventsOf(portal);

	const open = await portal.post(RESTORE_AP_1, { session: 1 });
	const done = await portal.post(pathOf("restore", "AP-2"), {});

	assert.equal(open.body.item.status, "open");
	assert.equal(done.body.item.status, "done");
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

// Which refusal comes first

for (const { name, action } of ADDRESSES) {
	test(`${name}: a body that does not fit is refused before a project that does not exist`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.post(pathOf(action, "NO-1", "NO"), {
			session: 0,
		});

		assert.equal(answer.status, 400);
	});

	test(`${name}: a project that does not exist is refused with 404, before a session it does not have`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.post(pathOf(action, "NO-1", "NO"), {
			session: 9,
		});

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no project with the key NO/);
	});

	test(`${name}: a session that is not one of the project is refused with 404, before a work item that does not exist`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.post(pathOf(action, "AP-9"), { session: 9 });

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no session 9/);
	});

	test(`${name}: a session that has ended is refused with 409, before a work item that does not exist, and records nothing`, async () => {
		const portal = await portalWithTwoSessions();
		await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
		const before = await eventsOf(portal);

		const answer = await portal.post(pathOf(action, "AP-9"), { session: 1 });

		assert.equal(answer.status, 409);
		assert.deepEqual(await eventsOf(portal), before);
	});

	test(`${name}: a work item that does not exist is refused with 404, after the sign of life`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventsOf(portal);

		const answer = await portal.post(pathOf(action, "AP-9"), { session: 1 });

		assert.equal(answer.status, 404);
		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});

	test(`${name}: a work item of another project is answered as one that does not exist`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.post(pathOf(action, "XY-1"), {});

		assert.equal(answer.status, 404);
	});
}

test("a work item that does not exist is refused before a done one would be", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(pathOf("archive", "AP-9"), {});

	assert.equal(answer.status, 404);
	assert.match(answer.body.refusal, /AP-9/);
});

// The lists and counts it leaves, and the places that still name it

test("the project's counts leave an archived work item out, and count it under archived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await archive(portal, "AP-1");
	await archive(portal, "AP-3");

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.counts, {
		open: 1,
		started: 0,
		done: 0,
		archived: 2,
	});
});

test("the project's counts have archived 0 when none is archived", async () => {
	const portal = await portalWithTwoSessions();

	const { body } = await portal.get("/projects/AP");

	assert.equal(body.counts.archived, 0);
});

test("the project's open and started items leave an archived work item out", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await portal.post("/projects/AP/items/AP-2/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await archive(portal, "AP-1");
	await archive(portal, "AP-2");

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(idsOf(body.openItems), []);
	assert.deepEqual(idsOf(body.startedItems), ["AP-3"]);
});

test("the briefing leaves an archived work item out", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/briefing");

	assert.deepEqual(idsOf(body.briefing.openItems), ["AP-2"]);
});

test("the list of work items leaves an archived work item out", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/items");

	assert.deepEqual(idsOf(body.items), ["AP-2"]);
});

test("a slice lists and counts the work items that are not archived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/slices", {
		title: "A slice",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-2/place", { slice: 1 });
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/slices/1");

	assert.deepEqual(idsOf(body.items), ["AP-2"]);
	assert.deepEqual(body.slice.counts, { open: 1, started: 0, done: 0 });
});

test("an epic lists and counts the work items that are not archived", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/epics", {
		title: "An epic",
		description: "",
	});
	await portal.post("/projects/AP/items/AP-1/place", { epic: 1 });
	await portal.post("/projects/AP/items/AP-2/place", { epic: 1 });
	await archive(portal, "AP-2");

	const { body } = await portal.get("/projects/AP/epics/1");

	assert.deepEqual(idsOf(body.items), ["AP-1"]);
	assert.deepEqual(body.epic.counts, { open: 1, started: 0, done: 0 });
});

test("an archived work item's own answer is still served, with the status archived", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const answer = await portal.get("/projects/AP/items/AP-1");

	assert.equal(answer.status, 200);
	assert.equal(answer.body.item.status, "archived");
	assert.deepEqual(
		answer.body.history.map((event: { kind: string }) => event.kind),
		["item-created", "item-archived"],
	);
});

test("a work item created after one was archived gets a number never used", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-2");

	const { body } = await portal.post("/projects/AP/items", task("A new task"));

	assert.equal(body.item.id, "AP-3");
});

// What an archived work item refuses

test("a claim on an archived work item is refused with 409 and its line", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const answer = await portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
	});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Work item AP-1 is archived: restore it first.",
	);
});

test("a finding on an archived work item is refused with 409 and its line", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const answer = await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		countsAgainst: "main",
		text: "A fault.",
	});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Work item AP-1 is archived: restore it first.",
	);
});

// Asking for the archived

test("the list of work items with the status archived has the archived alone, in the order created", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", task("The third task"));
	await archive(portal, "AP-3");
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/items?status=archived");

	assert.deepEqual(idsOf(body.items), ["AP-1", "AP-3"]);
	assert.equal(body.items[0].status, "archived");
});

test("the list of work items with another status has no archived work item", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/items?status=open");

	assert.deepEqual(idsOf(body.items), ["AP-2"]);
});

test("the list of work items with the status archived and a text has the archived that the text finds", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	await archive(portal, "AP-2");

	const { body } = await portal.get(
		"/projects/AP/items?status=archived&text=second",
	);

	assert.deepEqual(idsOf(body.items), ["AP-2"]);
});

test("the list of work items with the status archived and a kind has the archived of that kind", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A fault",
		description: "",
	});
	await archive(portal, "AP-1");
	await archive(portal, "AP-3");

	const { body } = await portal.get(
		"/projects/AP/items?status=archived&kind=defect",
	);

	assert.deepEqual(idsOf(body.items), ["AP-3"]);
});

test("the list of work items with a text and no status leaves the archived out", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/items?text=task");

	assert.deepEqual(idsOf(body.items), ["AP-2"]);
});

test("a search with the status archived finds the archived alone, and no handoff", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		done: "- The task was archived.",
	});

	const { body } = await portal.get(
		"/projects/AP/search?text=task&status=archived",
	);

	assert.deepEqual(body, {
		matches: [
			{
				item: "AP-1",
				kind: "task",
				status: "archived",
				title: "The first task",
				where: "title",
				line: "The first task",
			},
		],
		notShown: 0,
	});
});

test("a search with the status archived and a kind keeps the archived of that kind", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get(
		"/projects/AP/search?text=task&status=archived&kind=feature",
	);

	assert.deepEqual(body.matches, []);
});

test("a search with no status leaves the archived out", async () => {
	const portal = await portalWithTwoSessions();
	await archive(portal, "AP-1");

	const { body } = await portal.get("/projects/AP/search?text=first");

	assert.deepEqual(body.matches, []);
});

test("a status that is not one of the four is refused with 400, with the line every input that does not fit has", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get("/projects/AP/items?status=put-away");

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /^The input does not fit at "status": .*/);
});

// The feed

test("the activity's feed has the archive and the bringing back, each with its work item and the session that did it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(ARCHIVE_AP_1, { session: 1 });
	await portal.post(RESTORE_AP_1, {});

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(
		body.feed.slice(0, 2).map(({ at: _at, ...entry }: { at: string }) => entry),
		[
			{ what: "item-restored", item: "AP-1", itemTitle: "The first task" },
			{
				what: "item-archived",
				item: "AP-1",
				itemTitle: "The first task",
				session: 1,
			},
		],
	);
});
