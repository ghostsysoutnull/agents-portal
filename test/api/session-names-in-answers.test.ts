import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
	task,
} from "./portal.ts";
import { commitId, main, sendState, stateCommit } from "./repository-states.ts";

// The rules are in docs/design/session-names.md, "The pages write a session
// with its name (AP-181)", "Through REST". Session 2 is named "the design",
// then "the build"; session 1 has no name.

const NEWEST_NAME = "the build";

function claim(portal: Portal, item: string, body: object) {
	return portal.post(`/projects/AP/items/${item}/claim`, body);
}

// Session 2 holds AP-1 and wrote a note on it as "the design" at noon, and was
// named "the build" at 12:05. Session 1 holds AP-2 and wrote a note on it.
async function portalWithOneSessionNamedTwice(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await claim(portal, "AP-1", { session: 2, sessionName: "the design" });
	await portal.post("/projects/AP/items/AP-1/note", {
		session: 2,
		text: "Looked at the design.",
	});
	await claim(portal, "AP-2", { session: 1 });
	await portal.post("/projects/AP/items/AP-2/note", {
		session: 1,
		text: "Looked at the second task.",
	});
	portal.atMinute(5);
	await claim(portal, "AP-1", { session: 2, sessionName: NEWEST_NAME });
	return portal;
}

type Entry = {
	readonly session?: number;
	readonly sessionName?: string;
	readonly heldBy?: number;
	readonly heldByName?: string;
};

// The session, and its name, of each entry that has a session: an entry with
// no name has the key absent, not empty.
function sessionsAndNamesOf(entries: readonly Entry[]) {
	return entries
		.filter((entry) => entry.session !== undefined)
		.map((entry) =>
			"sessionName" in entry
				? `${entry.session} "${entry.sessionName}"`
				: `${entry.session}`,
		);
}

// Newest first: session 1's note and claim, session 2's note, claim and lead,
// and session 1's lead. Naming session 2 again added no line.
test("each entry of the activity's feed has the newest name of its session, and an entry of a session with none has no name", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(sessionsAndNamesOf(body.feed), [
		"1",
		"1",
		'2 "the build"',
		'2 "the build"',
		'2 "the build"',
		"1",
	]);
});

test("each work item under way has the name of the session that holds it, and its last entry has it too", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/activity");

	const started = body.work.started.map(
		({ id, heldBy, heldByName, last }: Entry & Record<string, Entry>) => ({
			id,
			heldBy,
			heldByName,
			lastBy: last?.sessionName,
		}),
	);
	assert.deepEqual(started, [
		{ id: "AP-2", heldBy: 1, heldByName: undefined, lastBy: undefined },
		{ id: "AP-1", heldBy: 2, heldByName: NEWEST_NAME, lastBy: NEWEST_NAME },
	]);
	assert.equal("heldByName" in body.work.started[0], false);
});

test("each question that waits has the name of the session that asked it, and none for a session with none", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	for (const session of [1, 2]) {
		await portal.post("/projects/AP/questions", {
			session,
			text: "Which?",
			options: [],
		});
	}

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(sessionsAndNamesOf(body.questions), ["1", '2 "the build"']);
});

test("the name of a session of the same number in another project is not lent", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await claim(portal, "XY-1", { session: 1, sessionName: "the other one" });

	const { body } = await portal.get("/projects/AP/activity");

	const ofSessionOne = body.feed.filter(({ session }: Entry) => session === 1);
	assert.deepEqual(sessionsAndNamesOf(ofSessionOne), ["1", "1", "1"]);
});

test("the project's started items name the holder beside its number, and none for a holder with none", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(
		body.startedItems.map(({ heldBy, heldByName }: Entry) =>
			heldByName === undefined ? `${heldBy}` : `${heldBy} "${heldByName}"`,
		),
		['2 "the build"', "1"],
	);
});

test("a handoff found by the search has the name of its session", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	for (const session of [1, 2]) {
		await portal.post(
			`/projects/AP/sessions/${session}/handoff`,
			handoffSections(),
		);
	}

	const { body } = await portal.get("/projects/AP/search?text=was%20done");

	assert.deepEqual(sessionsAndNamesOf(body.matches), ['2 "the build"', "1"]);
});

test("a work item found by the search is as before, with no name", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/search?text=design");

	assert.deepEqual(
		body.matches.map((match: object) => Object.keys(match).sort()),
		[["item", "kind", "line", "status", "title", "where"]],
	);
});

test("each note of a work item has the name of its session in its actor, and a note of an API caller none", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/items/AP-1/note", { text: "From outside." });

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.notes.map(({ actor }: { actor: object }) => actor),
		[
			{ kind: "session", session: 2, sessionName: NEWEST_NAME },
			{ kind: "api" },
		],
	);
});

test("each event of a work item's history has the name of its session in its actor", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/items/AP-2");

	assert.deepEqual(
		body.history.map(({ actor }: { actor: object }) => actor),
		[
			{ kind: "api" },
			{ kind: "session", session: 1 },
			{ kind: "session", session: 1 },
		],
	);
});

test("an event of a named session in a work item's history has its newest name", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.history.map(({ actor }: { actor: Entry }) => actor.sessionName),
		[undefined, NEWEST_NAME, NEWEST_NAME],
	);
});

test("a commit of a work item has the name of the session that held it, and a commit of no session none", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await sendState(
		portal,
		[
			stateCommit(commitId("c1"), [], { message: "AP-1: a change" }),
			stateCommit(commitId("c2"), [commitId("c1")], {
				message: "AP-1: made before any claim",
				at: "2026-12-04T11:00:00Z",
			}),
		],
		[main(commitId("c2"))],
	);

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.commits.map(({ session, sessionName }: Entry) => ({
			session,
			sessionName,
		})),
		[
			{ session: undefined, sessionName: undefined },
			{ session: 2, sessionName: NEWEST_NAME },
		],
	);
});

test("a work item's findings and runs are as before, with no name", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/items/AP-1/finding", {
		session: 2,
		foundBy: "reviewer",
		text: "A fault.",
		countsAgainst: "main",
	});

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.equal(JSON.stringify(body.findings).includes("sessionName"), false);
	assert.equal(JSON.stringify(body.runs).includes("sessionName"), false);
});

test("a session's answer has each of its namings, oldest first, with its time", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/sessions/2");

	assert.deepEqual(body.namings, [
		{ name: "the design", at: "2026-12-04T12:00:00Z" },
		{ name: NEWEST_NAME, at: "2026-12-04T12:05:00Z" },
	]);
});

test("a session that never named itself has no naming in its answer", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/sessions/1");

	assert.deepEqual(body.namings, []);
});

test("a session's handoff gains no name in the session's answer", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/sessions/2/handoff", handoffSections());

	const { body } = await portal.get("/projects/AP/sessions/2");

	assert.equal("sessionName" in body.handoff, false);
});

// Session 1 started retrospective 1, which session 2 took over and holds.
async function portalWithRetrospectiveTakenOver(): Promise<Portal> {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/release", { session: 1 });
	await claim(portal, "AP-3", { session: 2 });
	return portal;
}

test("each retrospective has the names of the session that started it and of the one that holds it", async () => {
	const portal = await portalWithRetrospectiveTakenOver();

	const { body } = await portal.get("/projects/AP/retrospectives");

	const [retrospective] = body.retrospectives;
	assert.deepEqual(
		{
			session: retrospective.session,
			hasSessionName: "sessionName" in retrospective,
			heldBy: retrospective.heldBy,
			heldByName: retrospective.heldByName,
		},
		{ session: 1, hasSessionName: false, heldBy: 2, heldByName: NEWEST_NAME },
	);
});

test("a retrospective's own answer has the names of who started and who holds it", async () => {
	const portal = await portalWithRetrospectiveTakenOver();

	const { body } = await portal.get("/projects/AP/retrospectives/1");

	assert.equal("sessionName" in body.retrospective, false);
	assert.equal(body.retrospective.heldByName, NEWEST_NAME);
});

// Its work item created, claimed and released by session 1, which has no
// name, then claimed by session 2 and its kind made.
test("each line of a retrospective's history has the name of its session", async () => {
	const portal = await portalWithRetrospectiveTakenOver();
	await portal.post("/projects/AP/retrospectives/kinds", {
		session: 2,
		name: "Zeta",
		belongs: "Zeta belongs here.",
	});

	const { body } = await portal.get("/projects/AP/retrospectives/1");

	const names = body.history.map((line: Entry & { actor?: Entry }) =>
		"actor" in line ? line.actor?.sessionName : line.sessionName,
	);
	assert.deepEqual(names, [
		undefined,
		undefined,
		undefined,
		NEWEST_NAME,
		NEWEST_NAME,
	]);
});

for (const group of ["slices", "epics"]) {
	test(`each event of the history of one of the ${group} has the name of its session in its actor`, async () => {
		const portal = await portalWithOneSessionNamedTwice();
		await portal.post(`/projects/AP/${group}`, {
			...task("A group"),
			session: 2,
		});
		await portal.post(`/projects/AP/${group}`, {
			...task("Another group"),
			session: 1,
		});

		const one = await portal.get(`/projects/AP/${group}/1`);
		const other = await portal.get(`/projects/AP/${group}/2`);

		const actorsOf = ({ body }: { body: Record<string, Entry> }) =>
			Object.values(body)
				.flatMap((part) => (part as { history?: object[] }).history ?? [])
				.map(({ actor }: { actor?: object }) => actor);
		assert.deepEqual(actorsOf(one), [
			{ kind: "session", session: 2, sessionName: NEWEST_NAME },
		]);
		assert.deepEqual(actorsOf(other), [{ kind: "session", session: 1 }]);
	});
}

test("a question answered on the page is answered with the name of the session that asked it", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/questions", {
		session: 2,
		text: "Which?",
		options: ["A", "B"],
	});

	const { body } = await portal.post(
		"/projects/AP/questions/1/answer-on-page",
		{ answer: "A" },
	);

	assert.equal(body.question.sessionName, NEWEST_NAME);
});

test("a question of a session with no name is answered on the page with no name", async () => {
	const portal = await portalWithOneSessionNamedTwice();
	await portal.post("/projects/AP/questions", {
		session: 1,
		text: "Which?",
		options: ["A", "B"],
	});

	const { body } = await portal.post(
		"/projects/AP/questions/1/answer-on-page",
		{ answer: "A" },
	);

	assert.equal("sessionName" in body.question, false);
});

test("the events of a project are as before, with no name", async () => {
	const portal = await portalWithOneSessionNamedTwice();

	const { body } = await portal.get("/projects/AP/events");

	assert.equal(
		JSON.stringify(body).includes("sessionName"),
		false,
		"an event's actor gains no name",
	);
});
