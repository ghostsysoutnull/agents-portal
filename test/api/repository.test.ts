import assert from "node:assert/strict";
import { test } from "node:test";
import {
	eventKinds,
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

const REPOSITORY = "/projects/AP/repository";
const COMMITS = "/projects/AP/commits";

// A commit's id, told apart by its last characters.
function id(tail: string): string {
	return tail.padStart(40, "0");
}

const [c1, c2] = [id("c1"), id("c2")];

function commit(commitId: string, parents: string[], at: string) {
	return {
		id: commitId,
		parents,
		message: "AP-1: a change\n\nMore.",
		author: "Ada Lovelace",
		at,
	};
}

// c1 on origin/main, and c2 after it on main.
function twoCommitState() {
	return {
		commits: [
			commit(c1, [], "2026-12-05T10:01:00Z"),
			commit(c2, [c1], "2026-12-05T12:02:00.5+01:00"),
		],
		branches: [
			{ name: "main", tip: c2 },
			{ name: "main", remote: "origin", tip: c1 },
		],
	};
}

const twoCommitRepository = {
	branches: [
		{ name: "main", tip: c2 },
		{ name: "main", remote: "origin", tip: c1 },
	],
	notPushed: [c2],
	remotes: [],
};

async function eventCount(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

test("a state answers where the branches stand and the commits not pushed", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(REPOSITORY, twoCommitState());

	assert.deepEqual(answer, { status: 200, body: twoCommitRepository });
});

test("the repository is answered as the last state left it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(REPOSITORY, twoCommitState());

	const answer = await portal.get(REPOSITORY);

	assert.deepEqual(answer, { status: 200, body: twoCommitRepository });
});

test("the commits are answered newest first, with what is kept and their state", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(REPOSITORY, twoCommitState());

	const answer = await portal.get(COMMITS);

	const kept = {
		message: "AP-1: a change",
		author: "Ada Lovelace",
		workItems: [{ id: "AP-1", kind: "task", title: "The first task" }],
	};
	const onMain = { name: "main" };
	assert.deepEqual(answer, {
		status: 200,
		body: {
			commits: [
				{
					id: c2,
					...kept,
					at: "2026-12-05T11:02:00Z",
					branch: onMain,
					state: "not-pushed",
				},
				{
					id: c1,
					...kept,
					at: "2026-12-05T10:01:00Z",
					branch: onMain,
					state: "pushed",
				},
			],
		},
	});
});

test("a commit no branch has is answered with no branch", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(REPOSITORY, {
		commits: [commit(c1, [], "2026-12-05T10:01:00Z")],
		branches: [],
	});

	const { body } = await portal.get(COMMITS);

	assert.equal("branch" in body.commits[0], false);
	assert.equal(body.commits[0].state, "on-no-branch");
});

test("a project with no commit answers with empty lists", async () => {
	const portal = await portalWithTwoSessions();

	const repository = await portal.get(REPOSITORY);
	const commits = await portal.get(COMMITS);

	assert.deepEqual(repository.body, {
		branches: [],
		notPushed: [],
		remotes: [],
	});
	assert.deepEqual(commits.body, { commits: [] });
});

test("an unknown project is refused with 404 at each address", async () => {
	const portal = await portalWithTwoSessions();

	const answers = [
		await portal.post("/projects/NO/repository", twoCommitState()),
		await portal.get("/projects/NO/repository"),
		await portal.get("/projects/NO/commits"),
	];

	assert.deepEqual(
		answers.map(({ status }) => status),
		[404, 404, 404],
	);
});

// Each body that does not fit, by the way it does not.
const bodiesThatDoNotFit: ReadonlyArray<readonly [string, object]> = [
	["commits is missing", { branches: [] }],
	["commits is not a list", { commits: {}, branches: [] }],
	["branches is missing", { commits: [] }],
	["branches is not a list", { commits: [], branches: "main" }],
	["a commit's id is too short", stateWithCommit({ id: "c1" })],
	["a commit's id has a capital letter", stateWithCommit({ id: id("C1") })],
	["a commit's id has a letter past f", stateWithCommit({ id: id("g1") })],
	["a commit's parents are missing", stateWithCommit({ parents: undefined })],
	["a commit's parent is not an id", stateWithCommit({ parents: ["main"] })],
	["a commit's message is missing", stateWithCommit({ message: undefined })],
	["a commit's message is not text", stateWithCommit({ message: 7 })],
	["a commit's author is empty", stateWithCommit({ author: "" })],
	["a commit's time is missing", stateWithCommit({ at: undefined })],
	[
		"a commit's time has no offset",
		stateWithCommit({ at: "2026-12-05T10:01:00" }),
	],
	["a commit's time is not a time", stateWithCommit({ at: "yesterday" })],
	["a branch's name is empty", stateWithBranch({ name: "" })],
	["a branch's name is missing", stateWithBranch({ name: undefined })],
	["a branch's remote is empty", stateWithBranch({ remote: "" })],
	["a branch's tip is missing", stateWithBranch({ tip: undefined })],
	["a branch's tip is not an id", stateWithBranch({ tip: "HEAD" })],
	[
		"one id is twice in commits",
		{
			commits: [
				commit(c1, [], "2026-12-05T10:01:00Z"),
				commit(c1, [], "2026-12-05T10:02:00Z"),
			],
			branches: [],
		},
	],
	[
		"two branches have the same name and remote",
		{
			commits: [commit(c1, [], "2026-12-05T10:01:00Z")],
			branches: [
				{ name: "main", remote: "origin", tip: c1 },
				{ name: "main", remote: "origin", tip: c1 },
			],
		},
	],
];

function stateWithCommit(changed: object) {
	return {
		commits: [{ ...commit(c1, [], "2026-12-05T10:01:00Z"), ...changed }],
		branches: [],
	};
}

function stateWithBranch(changed: object) {
	return {
		commits: [commit(c1, [], "2026-12-05T10:01:00Z")],
		branches: [{ name: "main", remote: "origin", tip: c1, ...changed }],
	};
}

for (const [how, body] of bodiesThatDoNotFit) {
	test(`a body that does not fit is refused with 400 and records nothing: ${how}`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventCount(portal);

		const answer = await portal.post(REPOSITORY, body);

		assert.equal(answer.status, 400);
		assert.match(answer.body.refusal, /^The input does not fit at /);
		assert.equal(await eventCount(portal), before);
	});
}

test("a branch of the clone and a remote's branch of one name fit together", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(REPOSITORY, twoCommitState());

	assert.equal(answer.status, 200);
});

test("a body that does not fit is refused with 400 before an unknown project", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/repository", { commits: [] });

	assert.equal(answer.status, 400);
});

test("a body that does not fit is refused with 400 before a commit that is missing", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	const answer = await portal.post(REPOSITORY, {
		commits: [],
		branches: [
			{ name: "main", remote: "origin", tip: c1 },
			{ name: "main", remote: "origin", tip: c1 },
		],
	});

	assert.equal(answer.status, 400);
	assert.equal(await eventCount(portal), before);
});

test("a commit that names a work item is no part of its history", async () => {
	const portal = await portalWithTwoSessions();
	const before = await portal.get("/projects/AP/items/AP-1");

	await portal.post(REPOSITORY, twoCommitState());

	const after = await portal.get("/projects/AP/items/AP-1");
	assert.equal(after.status, 200);
	assert.deepEqual(after.body.history, before.body.history);
});

test("an unknown project is refused with 404 before a commit that is missing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/repository", {
		commits: [],
		branches: [{ name: "main", tip: c1 }],
	});

	assert.equal(answer.status, 404);
});

test("a state with a commit missing is refused with 409, names the commit and records nothing", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	const answer = await portal.post(REPOSITORY, {
		commits: [commit(c2, [c1], "2026-12-05T10:02:00Z")],
		branches: [{ name: "main", tip: c2 }],
	});

	assert.deepEqual(answer, {
		status: 409,
		body: {
			refusal: `The portal lacks commit ${c1}: send every commit that a branch has.`,
		},
	});
	assert.equal(await eventCount(portal), before);
});

test("a state's session is not read: it adds no sign of life and its events are an API caller's", async () => {
	const portal = await portalWithTwoSessions();
	const before = await eventCount(portal);

	const answer = await portal.post(REPOSITORY, {
		...twoCommitState(),
		session: 1,
	});

	assert.equal(answer.status, 200);
	const { body } = await portal.get("/projects/AP/events");
	const added = body.events.slice(before);
	assert.deepEqual(
		added.map(({ kind }: { kind: string }) => kind),
		["commit-recorded", "commit-recorded", "branch-moved", "branch-moved"],
	);
	for (const event of added) {
		assert.deepEqual(event.actor, { kind: "api" });
	}
});

test("a state that names an ended session is not refused", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	const before = await eventCount(portal);

	const answer = await portal.post(REPOSITORY, {
		...twoCommitState(),
		session: 1,
	});

	assert.equal(answer.status, 200);
	assert.equal(await eventCount(portal), before + 4);
});

test("a state's session that is not a session's number is not read either", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(REPOSITORY, {
		...twoCommitState(),
		session: "anything",
	});

	assert.equal(answer.status, 200);
});
