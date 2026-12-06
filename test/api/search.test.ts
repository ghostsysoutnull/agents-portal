import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const NO_WORD_LINE =
	'The input does not fit at "text": a search text has at least one word. Fix it and call again.';

// The two addresses that take a search text, in a project that exists and in
// one that does not.
const search = { name: "the search", path: "/projects/AP/search" };
const items = { name: "the list of work items", path: "/projects/AP/items" };
const missingSearch = {
	name: "the search of a missing project",
	path: "/projects/NO/search",
};
const missingItems = {
	name: "the list of a missing project",
	path: "/projects/NO/items",
};

// AP-3, a defect, is started by session 1. Session 2 has handed off.
async function portalWithMatches(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items", {
		kind: "defect",
		title: "A task is lost",
		description: "Seen: the first task is gone.",
		session: 1,
		claim: true,
	});
	await portal.post("/projects/AP/items/AP-2/note", {
		text: "Next to the first task.",
	});
	await portal.post("/projects/AP/sessions/2/handoff", {
		...handoffSections(),
		left: "- The first task is left.",
	});
	return portal;
}

async function endSession1(portal: Portal): Promise<void> {
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
}

test("a search answers the work items' matches, with each match's fields, then the handoffs'", async () => {
	const portal = await portalWithMatches();

	const answer = await portal.get("/projects/AP/search?text=first%20task");

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		matches: [
			{
				item: "AP-1",
				kind: "task",
				status: "open",
				title: "The first task",
				where: "title",
				line: "The first task",
			},
			{
				item: "AP-2",
				kind: "task",
				status: "open",
				title: "The second task",
				where: "note",
				line: "Next to the first task.",
			},
			{
				item: "AP-3",
				kind: "defect",
				status: "started",
				title: "A task is lost",
				where: "description",
				line: "Seen: the first task is gone.",
			},
			{
				session: 2,
				at: "2026-12-04T12:00:00Z",
				where: "left",
				line: "- The first task is left.",
			},
		],
		notShown: 0,
	});
});

test("a search that finds nothing answers no match and nothing not shown", async () => {
	const portal = await portalWithMatches();

	const answer = await portal.get("/projects/AP/search?text=zebra");

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, { matches: [], notShown: 0 });
});

test("a search counts the matches beyond the first 20", async () => {
	const portal = await portalWithTwoSessions();
	for (let created = 1; created <= 21; created++) {
		await portal.post("/projects/AP/items", {
			kind: "task",
			title: `Page ${created}`,
			description: "",
		});
	}

	const { body } = await portal.get("/projects/AP/search?text=page");

	assert.equal(body.matches.length, 20);
	assert.equal(body.notShown, 1);
});

test("a search with a kind and a status keeps the work items of both, and no handoff", async () => {
	const portal = await portalWithMatches();

	const { body } = await portal.get(
		"/projects/AP/search?text=task&kind=defect&status=started",
	);

	assert.deepEqual(
		body.matches.map((match: { item: string }) => match.item),
		["AP-3"],
	);
});

test("a search with a kind alone leaves the handoffs out", async () => {
	const portal = await portalWithMatches();

	const { body } = await portal.get("/projects/AP/search?text=left&kind=task");

	assert.deepEqual(body, { matches: [], notShown: 0 });
});

test("a search without a text is refused", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.get(search.path);

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /^The input does not fit at "text"/);
});

for (const { name, path } of [search, items]) {
	test(`${name} refuses a text with no word, with the line of input that does not fit`, async () => {
		const portal = await portalWithTwoSessions();

		for (const text of ["", "%20%09%0A"]) {
			const answer = await portal.get(`${path}?text=${text}`);

			assert.equal(answer.status, 400);
			assert.equal(answer.body.refusal, NO_WORD_LINE);
		}
	});

	test(`${name} refuses a kind that is not one of the kinds`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=task&kind=chore`);

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, /at "kind"/);
	});

	test(`${name} refuses a status that is not one of the statuses`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=task&status=held`);

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, /at "status"/);
	});
}

for (const { name, path } of [missingSearch, missingItems]) {
	test(`${name} is refused with 404`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=task`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no project with the key NO/);
	});

	test(`${name} with no session and no word is refused for the text first`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=%20`);

		assert.equal(answer.status, 400);
		assert.equal(answer.body.refusal, NO_WORD_LINE);
	});

	test(`${name} with a session and no word is refused for the project first`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=%20&session=1`);

		assert.equal(answer.status, 404);
	});
}

for (const { name, path } of [search, items]) {
	test(`${name} with a session that does not exist and no word is refused for the session first`, async () => {
		const portal = await portalWithTwoSessions();

		const answer = await portal.get(`${path}?text=%20&session=9`);

		assert.equal(answer.status, 404);
		assert.match(answer.body.refusal, /no session 9/);
	});

	test(`${name} with an ended session and no word is refused for the session first`, async () => {
		const portal = await portalWithTwoSessions();
		await endSession1(portal);

		const answer = await portal.get(`${path}?text=%20&session=1`);

		assert.equal(answer.status, 409);
	});

	test(`${name} with a session is that session's sign of life`, async () => {
		const portal = await portalWithTwoSessions();

		await portal.get(`${path}?text=task&session=1`);

		assert.deepEqual((await eventKinds(portal, "AP")).slice(-1), [
			"session-seen",
		]);
	});

	test(`${name} with no session records nothing`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventKinds(portal, "AP");

		await portal.get(`${path}?text=task`);

		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("the text filter keeps whole work items found by a title, a description or a note, in the order created", async () => {
	const portal = await portalWithMatches();
	const { body: all } = await portal.get("/projects/AP/items");

	const answer = await portal.get("/projects/AP/items?text=first%20task");

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, { items: all.items });
});

test("the text filter leaves out the work items whose lines do not hold every word", async () => {
	const portal = await portalWithMatches();

	const { body } = await portal.get("/projects/AP/items?text=second");

	assert.deepEqual(
		body.items.map((workItem: { id: string }) => workItem.id),
		["AP-2"],
	);
});

test("the text filter is not capped", async () => {
	const portal = await portalWithTwoSessions();
	for (let created = 1; created <= 21; created++) {
		await portal.post("/projects/AP/items", {
			kind: "task",
			title: `Page ${created}`,
			description: "",
		});
	}

	const { body } = await portal.get("/projects/AP/items?text=page");

	assert.equal(body.items.length, 21);
});

test("the text filter with a kind and a status keeps the work items of all three", async () => {
	const portal = await portalWithMatches();

	const { body } = await portal.get(
		"/projects/AP/items?text=first%20task&kind=defect&status=started",
	);

	assert.deepEqual(
		body.items.map((workItem: { id: string }) => workItem.id),
		["AP-3"],
	);
});
