import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions, task } from "./portal.ts";
import {
	commitId,
	main,
	originMain,
	originNext,
	sendState,
	stateCommit,
} from "./repository-states.ts";

const [c1, c2, c3] = [commitId("c1"), commitId("c2"), commitId("c3")];

const COMMIT_KINDS = [
	"commit-recorded",
	"commits-arrived-pushed",
	"push-recorded",
];

type Entry = { readonly what: string; readonly [key: string]: unknown };

async function feedOf(portal: Portal): Promise<Entry[]> {
	const { body } = await portal.get("/projects/AP/activity");
	return body.feed;
}

// The feed's entries of commits and pushes, newest first.
async function commitEntriesOf(portal: Portal): Promise<Entry[]> {
	return (await feedOf(portal)).filter(({ what }) =>
		COMMIT_KINDS.includes(what),
	);
}

test("a commit not pushed has an entry at the time the portal learned of it, with what is kept of it and its session", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);

	await sendState(
		portal,
		[stateCommit(c1, [], { message: "AP-1: a change\n\nMore." })],
		[main(c1)],
	);

	assert.deepEqual(await commitEntriesOf(portal), [
		{
			at: "2026-12-04T12:05:00Z",
			what: "commit-recorded",
			commit: c1,
			message: "AP-1: a change",
			author: "Ada Lovelace",
			branch: { name: "main" },
			session: 1,
			items: ["AP-1"],
		},
	]);
});

test("a commit that names no work item is marked in its entry, and one on no branch has none", async () => {
	const portal = await portalWithTwoSessions();

	await sendState(portal, [stateCommit(c1, [], { message: "AP-99" })], []);

	const [entry] = await commitEntriesOf(portal);
	assert.equal(entry?.namesNoWorkItem, true);
	assert.equal(entry !== undefined && "branch" in entry, false);
});

// The work items of the entry of the one commit that the message names.
async function itemsOfCommit(portal: Portal, message: string) {
	await sendState(portal, [stateCommit(c1, [], { message })], [main(c1)]);
	const [entry] = await commitEntriesOf(portal);
	return { items: entry?.items, namesNoWorkItem: entry?.namesNoWorkItem };
}

test("a commit's entry has the work items its message names, in the order it names them", async () => {
	const portal = await portalWithTwoSessions();

	const named = await itemsOfCommit(portal, "AP-2 and AP-1: two changes");

	assert.deepEqual(named, {
		items: ["AP-2", "AP-1"],
		namesNoWorkItem: undefined,
	});
});

test("a commit's entry leaves out an id that is no work item of the project", async () => {
	const portal = await portalWithTwoSessions();

	const named = await itemsOfCommit(portal, "AP-99 and AP-1: a change");

	assert.deepEqual(named, { items: ["AP-1"], namesNoWorkItem: undefined });
});

test("a commit's entry that names no work item has no work items", async () => {
	const portal = await portalWithTwoSessions();

	const named = await itemsOfCommit(portal, "A change of no work item");

	assert.deepEqual(named, { items: undefined, namesNoWorkItem: true });
});

test("a commit that names a work item created after it has it from then on", async () => {
	const portal = await portalWithTwoSessions();
	const before = await itemsOfCommit(portal, "AP-3: a change");

	await portal.post("/projects/AP/items", task("The third task"));

	const [after] = await commitEntriesOf(portal);
	assert.deepEqual(
		[before, after?.items, after?.namesNoWorkItem],
		[{ items: undefined, namesNoWorkItem: true }, ["AP-3"], undefined],
	);
});

test("an entry of a commit with no session has none, though it names a work item", async () => {
	const portal = await portalWithTwoSessions();

	await sendState(
		portal,
		[stateCommit(c1, [], { message: "AP-1" })],
		[main(c1)],
	);

	const [entry] = await commitEntriesOf(portal);
	assert.equal(entry !== undefined && "session" in entry, false);
	assert.equal(entry !== undefined && "namesNoWorkItem" in entry, false);
});

test("the commits one state brings that arrived pushed are one entry, with their count", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(5);

	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1]), stateCommit(c3, [c2])],
		[main(c3), originMain(c3)],
	);

	assert.deepEqual(await commitEntriesOf(portal), [
		{ at: "2026-12-04T12:05:00Z", what: "commits-arrived-pushed", count: 3 },
	]);
});

test("two states in a row that each bring commits that arrived pushed have an entry each", async () => {
	const portal = await portalWithTwoSessions();
	await sendState(portal, [stateCommit(c1, [])], [originMain(c1)]);

	await sendState(
		portal,
		[stateCommit(c2, [c1]), stateCommit(c3, [c2])],
		[originMain(c3)],
	);

	const entries = await commitEntriesOf(portal);
	assert.deepEqual(
		entries.map(({ what, count }) => [what, count]),
		[
			["commits-arrived-pushed", 2],
			["commits-arrived-pushed", 1],
		],
	);
});

test("a state that brings commits of both kinds has an entry for the one not pushed and one for those that arrived pushed", async () => {
	const portal = await portalWithTwoSessions();

	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1])],
		[main(c2), originMain(c1)],
	);

	const entries = await commitEntriesOf(portal);
	assert.deepEqual(
		entries.map(({ what, commit, count }) => [what, commit ?? count]),
		[
			["commit-recorded", c2],
			["commits-arrived-pushed", 1],
		],
	);
});

test("the entry of the commits that arrived pushed stands where the first of them stands", async () => {
	const portal = await portalWithTwoSessions();

	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1]), stateCommit(c3, [c1])],
		[main(c2), originNext(c3)],
	);

	const entries = await commitEntriesOf(portal);
	assert.deepEqual(
		entries.map(({ what, commit, count }) => [what, commit ?? count]),
		[
			["commit-recorded", c2],
			["commits-arrived-pushed", 2],
		],
	);
});

test("a push has an entry with its count of commits and its branches, and no session", async () => {
	const portal = await portalWithTwoSessions();
	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1])],
		[main(c2)],
	);
	portal.atMinute(5);

	await sendState(portal, [], [main(c2), originNext(c2), originMain(c2)]);

	const [push] = await commitEntriesOf(portal);
	assert.deepEqual(push, {
		at: "2026-12-04T12:05:00Z",
		what: "push-recorded",
		count: 2,
		branches: [
			{ name: "main", remote: "origin" },
			{ name: "next", remote: "origin" },
		],
	});
});

test("a branch that moved has no entry", async () => {
	const portal = await portalWithTwoSessions();
	await sendState(portal, [stateCommit(c1, [])], [main(c1)]);
	const before = await feedOf(portal);

	await sendState(portal, [], [main(c1), { name: "next", tip: c1 }]);

	assert.deepEqual(await feedOf(portal), before);
});

test("the entries of commits and pushes name no work item and no cause", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await sendState(
		portal,
		[stateCommit(c1, [], { message: "AP-1" }), stateCommit(c2, [c1])],
		[main(c2), originMain(c1)],
	);
	await sendState(portal, [], [main(c2), originMain(c2)]);

	const entries = await commitEntriesOf(portal);

	assert.equal(entries.length, 3);
	for (const entry of entries) {
		for (const key of ["item", "itemTitle", "cause"]) {
			assert.equal(key in entry, false, `${entry.what} has ${key}`);
		}
	}
});

test("the commits that arrived pushed count as one of the 50 entries of the feed", async () => {
	const portal = await portalWithTwoSessions();
	portal.atMinute(1);
	await sendState(
		portal,
		[stateCommit(c1, []), stateCommit(c2, [c1]), stateCommit(c3, [c2])],
		[originMain(c3)],
	);
	portal.atMinute(2);
	for (let note = 0; note < 46; note += 1) {
		await portal.post("/projects/AP/items/AP-1/note", { text: "A note." });
	}

	const feed = await feedOf(portal);

	assert.equal(feed.length, 50);
	assert.deepEqual(feed[46], {
		at: "2026-12-04T12:01:00Z",
		what: "commits-arrived-pushed",
		count: 3,
	});
});

test("a commit's entry loses its session once that session is found dead", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	portal.atMinute(5);
	await sendState(
		portal,
		[stateCommit(c1, [], { message: "AP-1", at: "2026-12-04T12:05:00Z" })],
		[main(c1)],
	);
	portal.atMinute(20);
	const [whileHeld] = await commitEntriesOf(portal);

	portal.atMinute(31);

	const [once] = await commitEntriesOf(portal);
	assert.equal(whileHeld?.session, 1);
	assert.equal(once !== undefined && "session" in once, false);
});
