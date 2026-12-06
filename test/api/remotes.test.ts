import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";
import {
	commitId,
	main,
	originMain,
	stateCommit,
} from "./repository-states.ts";

const REPOSITORY = "/projects/AP/repository";

const [c1, c2] = [commitId("c1"), commitId("c2")];

const ENGINE = "https://github.com/ada/engine";

const origin = { name: "origin", web: ENGINE };

// c1 on main and on origin/main, with the remotes given.
function pushedState(remotes?: readonly object[]) {
	return {
		commits: [stateCommit(c1, [], { message: "AP-1: a change" })],
		branches: [main(c1), originMain(c1)],
		...(remotes === undefined ? {} : { remotes }),
	};
}

async function eventCount(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

async function postState(portal: Portal, state: object): Promise<void> {
	const { status } = await portal.post(REPOSITORY, state);
	assert.equal(status, 200, "the state is taken");
}

test("a state with remotes is answered with them", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(REPOSITORY, pushedState([origin]));

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.remotes, [origin]);
});

test("the repository is answered with its remotes in the order of their names", async () => {
	const portal = await portalWithTwoSessions();
	const upstream = { name: "Upstream", web: "https://github.com/grace/engine" };
	await postState(portal, pushedState([origin, upstream]));

	const answer = await portal.get(REPOSITORY);

	assert.deepEqual(answer.body.remotes, [upstream, origin]);
});

test("a state with no remotes is taken, and leaves the remotes as they are", async () => {
	const portal = await portalWithTwoSessions();
	await postState(portal, pushedState([origin]));

	const answer = await portal.post(REPOSITORY, pushedState());

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.remotes, [origin]);
});

test("a state with an empty list of remotes is taken, and the remotes are gone", async () => {
	const portal = await portalWithTwoSessions();
	await postState(portal, pushedState([origin]));

	const answer = await portal.post(REPOSITORY, pushedState([]));

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.remotes, []);
});

test("an entry with a third field is taken, and the field is not read", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		REPOSITORY,
		pushedState([{ ...origin, address: "git@github.com:ada/engine.git" }]),
	);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.remotes, [origin]);
});

test("the events address answers a remote's event", async () => {
	const portal = await portalWithTwoSessions();
	await postState(portal, pushedState([origin]));

	const { body } = await portal.get("/projects/AP/events");

	const recorded = body.events.filter(
		({ kind }: { kind: string }) => kind === "remote-recorded",
	);
	assert.deepEqual(
		recorded.map(({ actor, details }: { actor: object; details: object }) => ({
			actor,
			details,
		})),
		[{ actor: { kind: "api" }, details: { remote: "origin", web: ENGINE } }],
	);
});

// Each list of remotes that does not fit, by the way it does not.
const remotesThatDoNotFit: ReadonlyArray<readonly [string, unknown]> = [
	["remotes is not a list", origin],
	["an entry has no name", [{ web: ENGINE }]],
	["an entry has no web", [{ name: "origin" }]],
	["a name is empty", [{ name: "", web: ENGINE }]],
	["a name is a number", [{ name: 7, web: ENGINE }]],
	["a web is null", [{ name: "origin", web: null }]],
	[
		"a web is of http://",
		[{ name: "origin", web: "http://github.com/ada/engine" }],
	],
	[
		"a web is of another host",
		[{ name: "origin", web: "https://gitlab.com/ada/engine" }],
	],
	["a web has one part", [{ name: "origin", web: "https://github.com/ada" }]],
	["a web has three parts", [{ name: "origin", web: `${ENGINE}/tree` }]],
	["a web ends with /", [{ name: "origin", web: `${ENGINE}/` }]],
	[
		"a web has a space",
		[{ name: "origin", web: "https://github.com/ada/en gine" }],
	],
	["a web is of javascript:", [{ name: "origin", web: "javascript:alert(1)" }]],
	[
		"a web's owner is ..",
		[{ name: "origin", web: "https://github.com/../engine" }],
	],
	[
		"a web's repository is .",
		[{ name: "origin", web: "https://github.com/ada/." }],
	],
	[
		"one name is twice",
		[origin, { name: "origin", web: "https://github.com/grace/engine" }],
	],
];

for (const [how, remotes] of remotesThatDoNotFit) {
	test(`remotes that do not fit are refused with 400 and record nothing: ${how}`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventCount(portal);

		const answer = await portal.post(REPOSITORY, { ...pushedState(), remotes });

		assert.equal(answer.status, 400);
		assert.equal(await eventCount(portal), before);
	});
}

test("remotes that do not fit are refused with 400 before an unknown project", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/NO/repository", {
		...pushedState(),
		remotes: [{ name: "origin" }],
	});

	assert.equal(answer.status, 400);
});

test("remotes that do not fit are refused with 400 before a commit that is missing", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(REPOSITORY, {
		commits: [],
		branches: [main(c1)],
		remotes: [{ name: "origin" }],
	});

	assert.equal(answer.status, 400);
});

// c1 and c2 after it on main, then c1 pushed to origin. Neither arrived
// pushed, so each has its own entry in the feed.
async function portalWithOnePushedCommit(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await postState(portal, {
		commits: [
			stateCommit(c1, [], { message: "AP-1: a change" }),
			stateCommit(c2, [c1], { message: "AP-1: another change" }),
		],
		branches: [main(c2)],
	});
	await postState(portal, {
		commits: [],
		branches: [main(c2), originMain(c1)],
		remotes: [origin],
	});
	return portal;
}

// The web of each commit given, or "none", in the order given.
function websOf(commits: readonly { id: string; web?: string }[]) {
	return commits.map(({ id, web }) => [id, web ?? "none"]);
}

test("the commits are answered with the web of a pushed commit and none for one not pushed", async () => {
	const portal = await portalWithOnePushedCommit();

	const { body } = await portal.get("/projects/AP/commits");

	assert.deepEqual(websOf(body.commits), [
		[c2, "none"],
		[c1, `${ENGINE}/commit/${c1}`],
	]);
});

test("a work item's commits are answered with the web of a pushed commit and none for one not pushed", async () => {
	const portal = await portalWithOnePushedCommit();

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(websOf(body.commits), [
		[c1, `${ENGINE}/commit/${c1}`],
		[c2, "none"],
	]);
});

async function feedWebsOf(portal: Portal) {
	const { body } = await portal.get("/projects/AP/activity");
	const entries = body.feed.filter(
		({ what }: { what: string }) => what === "commit-recorded",
	);
	return entries.map(({ commit, web }: { commit: string; web?: string }) => [
		commit,
		web ?? "none",
	]);
}

test("the feed's entry of a pushed commit has its web, and one not pushed has none", async () => {
	const portal = await portalWithOnePushedCommit();

	assert.deepEqual(await feedWebsOf(portal), [
		[c2, "none"],
		[c1, `${ENGINE}/commit/${c1}`],
	]);
});

test("the feed's entry of a commit loses its web when its remote is gone", async () => {
	const portal = await portalWithOnePushedCommit();

	await postState(portal, {
		commits: [],
		branches: [main(c2), originMain(c1)],
		remotes: [],
	});

	assert.deepEqual(await feedWebsOf(portal), [
		[c2, "none"],
		[c1, "none"],
	]);
});
