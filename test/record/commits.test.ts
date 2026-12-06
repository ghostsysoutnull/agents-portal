import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import { CommitMissingError } from "../../src/record/commit-missing-error.ts";
import type { Actor, RecordedEvent } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-05T12:00:00Z");
const api: Actor = { kind: "api" };

// A commit's id, told apart by its last characters.
function id(tail: string): string {
	return tail.padStart(40, "0");
}

const [c1, c2, c3, c4] = [id("c1"), id("c2"), id("c3"), id("c4")];

type StateCommit = {
	readonly id: string;
	readonly parents: readonly string[];
	readonly message: string;
	readonly author: string;
	readonly at: Temporal.Instant;
};

// A commit as a state brings it, made at the minute given after 10:00.
function commit(
	commitId: string,
	parents: readonly string[],
	{ minute = 0, message = "A change" }: CommitOptions = {},
): StateCommit {
	return {
		id: commitId,
		parents,
		message,
		author: "Ada Lovelace",
		at: Temporal.Instant.from("2026-12-05T10:00:00Z").add({ minutes: minute }),
	};
}

type CommitOptions = { readonly minute?: number; readonly message?: string };

const main = (tip: string) => ({ name: "main", tip });
const next = (tip: string) => ({ name: "next", tip });
const originMain = (tip: string) => ({ name: "main", remote: "origin", tip });
const originNext = (tip: string) => ({ name: "next", remote: "origin", tip });

type Setup = PortalRecord & {
	// The kind and the details of every event of the project AP that is about
	// commits and branches, oldest first.
	readonly getEvents: () => readonly object[];
	// The state of each commit of AP, by its id.
	readonly getStates: () => Record<string, string>;
};

// The projects AP and XY, with no commits.
function recordWithTwoProjects(): Setup {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	return {
		...record,
		getEvents: () => record.log.getEvents("AP").flatMap(repositoryEventOf),
		getStates: () =>
			Object.fromEntries(
				record.commits.getAll("AP").map(({ id, state }) => [id, state]),
			),
	};
}

function repositoryEventOf(event: RecordedEvent): object[] {
	return event.kind === "commit-recorded" || event.kind === "branch-moved"
		? [{ kind: event.kind, details: event.details }]
		: [];
}

// AP has c1, then c2 and c3 on main, and origin/main stands at c1.
function recordWithThreeCommits(): Setup {
	const setup = recordWithTwoProjects();
	setup.commits.takeState(
		{
			project: "AP",
			commits: [
				commit(c1, [], { minute: 1 }),
				commit(c2, [c1], { minute: 2 }),
				commit(c3, [c2], { minute: 3 }),
			],
			branches: [main(c3), originMain(c1)],
		},
		api,
	);
	return setup;
}

test("a commit that only a branch of the clone has is not pushed", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{ project: "AP", commits: [commit(c1, [])], branches: [main(c1)] },
		api,
	);

	assert.deepEqual(setup.getStates(), { [c1]: "not-pushed" });
});

test("a commit is pushed when a remote's branch reaches it through parents", () => {
	const setup = recordWithThreeCommits();

	assert.deepEqual(setup.getStates(), {
		[c1]: "pushed",
		[c2]: "not-pushed",
		[c3]: "not-pushed",
	});
});

test("a commit becomes pushed when a remote's branch moves to have it", () => {
	const setup = recordWithThreeCommits();

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c3), originMain(c3)] },
		api,
	);

	assert.deepEqual(setup.getStates(), {
		[c1]: "pushed",
		[c2]: "pushed",
		[c3]: "pushed",
	});
});

test("a commit is pushed whichever remote's branch has it", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [])],
			branches: [next(c1), originMain(c1)],
		},
		api,
	);

	assert.deepEqual(setup.getStates(), { [c1]: "pushed" });
});

test("a commit that no branch has any longer is on no branch, and is not counted as not pushed", () => {
	const setup = recordWithThreeCommits();

	// c3 is amended into c4.
	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c4, [c2], { minute: 4 })],
			branches: [main(c4), originMain(c1)],
		},
		api,
	);

	assert.equal(setup.getStates()[c3], "on-no-branch");
	assert.deepEqual(setup.commits.getRepository("AP").notPushed, [c2, c4]);
});

test("a commit is not pushed again when the remote's branch is gone and the clone's keeps it", () => {
	const setup = recordWithTwoProjects();
	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [])],
			branches: [next(c1), originNext(c1)],
		},
		api,
	);

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [next(c1)] },
		api,
	);

	assert.deepEqual(setup.getStates(), { [c1]: "not-pushed" });
});

test("a commit that a branch has again reads by the branches again", () => {
	const setup = recordWithThreeCommits();
	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c2), originMain(c1)] },
		api,
	);
	assert.equal(setup.getStates()[c3], "on-no-branch");

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c3), originMain(c1)] },
		api,
	);

	assert.equal(setup.getStates()[c3], "not-pushed");
});

test("a state records each commit in the order given, then each branch in the order given", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [], { minute: 1 }), commit(c2, [c1], { minute: 2 })],
			branches: [main(c2), originMain(c1)],
		},
		api,
	);

	assert.deepEqual(setup.getEvents(), [
		{
			kind: "commit-recorded",
			details: {
				commit: c1,
				parents: [],
				message: "A change",
				author: "Ada Lovelace",
				at: "2026-12-05T10:01:00Z",
				names: [],
				branch: { name: "main" },
				arrivedPushed: true,
			},
		},
		{
			kind: "commit-recorded",
			details: {
				commit: c2,
				parents: [c1],
				message: "A change",
				author: "Ada Lovelace",
				at: "2026-12-05T10:02:00Z",
				names: [],
				branch: { name: "main" },
			},
		},
		{ kind: "branch-moved", details: { name: "main", tip: c2 } },
		{
			kind: "branch-moved",
			details: { name: "main", remote: "origin", tip: c1 },
		},
	]);
});

test("the events of a state are those of an API caller", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{ project: "AP", commits: [commit(c1, [])], branches: [main(c1)] },
		api,
	);

	const kinds = setup.log.getEvents("AP").map((event) => event.kind);
	assert.deepEqual(kinds, [
		"project-created",
		"commit-recorded",
		"branch-moved",
	]);
	const actors = setup.log.getEvents("AP").map((event) => event.actor);
	assert.deepEqual(actors, [api, api, api]);
});

test("a commit's branch is the first one of the state's list that has it", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [
				commit(c1, [], { minute: 1 }),
				commit(c2, [c1], { minute: 2 }),
				commit(c3, [c1], { minute: 3 }),
			],
			branches: [next(c2), main(c2), originNext(c3)],
		},
		api,
	);

	const branches = Object.fromEntries(
		setup.commits.getAll("AP").map(({ id, branch }) => [id, branch]),
	);
	assert.deepEqual(branches, {
		[c1]: { name: "next" },
		[c2]: { name: "next" },
		[c3]: { name: "next", remote: "origin" },
	});
	assert.deepEqual(setup.getEvents().slice(3), [
		{ kind: "branch-moved", details: { name: "next", tip: c2 } },
		{ kind: "branch-moved", details: { name: "main", tip: c2 } },
		{
			kind: "branch-moved",
			details: { name: "next", remote: "origin", tip: c3 },
		},
	]);
});

test("a commit that no branch of its state has is recorded with no branch", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [], { minute: 1 }), commit(c2, [c1], { minute: 2 })],
			branches: [main(c1)],
		},
		api,
	);

	const [newest] = setup.commits.getAll("AP");
	assert.equal(newest?.id, c2);
	assert.equal(newest?.branch, undefined);
	assert.equal(newest?.state, "on-no-branch");
});

test("only the first line of a message is kept", () => {
	const setup = recordWithTwoProjects();
	const messages = ["One\nTwo", "One\r\nTwo", "One", "", "\nTwo"];

	setup.commits.takeState(
		{
			project: "AP",
			commits: messages.map((message, place) =>
				commit(id(`a${place}`), [], { minute: place, message }),
			),
			branches: [],
		},
		api,
	);

	const kept = setup.commits
		.getAll("AP")
		.map(({ message }) => message)
		.reverse();
	assert.deepEqual(kept, ["One", "One", "One", "", ""]);
});

test("a commit names the ids of its project found anywhere in its message, each once", () => {
	const setup = recordWithTwoProjects();
	const message =
		"AP-12: a change\n\nFixes AP-3 and AP-12. Not XAP-4, ap-5, AP-5a, AP-06, -AP-7 or XY-1. Yes AP-8- and (AP-9).";

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [], { minute: 0, message })],
			branches: [],
		},
		api,
	);

	const [recorded] = setup.commits.getAll("AP");
	assert.deepEqual(recorded?.names, ["AP-12", "AP-3", "AP-8", "AP-9"]);
});

test("a commit of another project does not name this project's ids", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "XY",
			commits: [commit(c1, [], { minute: 0, message: "AP-1 and XY-2" })],
			branches: [],
		},
		api,
	);

	const [recorded] = setup.commits.getAll("XY");
	assert.deepEqual(recorded?.names, ["XY-2"]);
});

test("a commit the portal has is not recorded again, and its parents are not looked at", () => {
	const setup = recordWithThreeCommits();
	const before = setup.getEvents();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c2, [id("ff")], { minute: 9, message: "Another text" })],
			branches: [main(c3), originMain(c1)],
		},
		api,
	);

	assert.deepEqual(setup.getEvents(), before);
});

test("a state that changes nothing adds no event", () => {
	const setup = recordWithThreeCommits();
	const before = setup.log.getEvents("AP").length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c3), originMain(c1)] },
		api,
	);

	assert.equal(setup.log.getEvents("AP").length, before);
});

test("only the branches that moved are recorded", () => {
	const setup = recordWithThreeCommits();
	const before = setup.getEvents().length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c3), originMain(c2)] },
		api,
	);

	assert.deepEqual(setup.getEvents().slice(before), [
		{
			kind: "branch-moved",
			details: { name: "main", remote: "origin", tip: c2 },
		},
	]);
});

test("a state whose commit has a parent the portal lacks is refused, and records nothing", () => {
	const setup = recordWithThreeCommits();
	const before = setup.getEvents();

	assert.throws(
		() =>
			setup.commits.takeState(
				{
					project: "AP",
					commits: [commit(c4, [c3, id("ff")], { minute: 4 })],
					branches: [main(c4), originMain(c1)],
				},
				api,
			),
		(error) => error instanceof CommitMissingError && error.commit === id("ff"),
	);
	assert.deepEqual(setup.getEvents(), before);
});

test("a parent that comes later in the list is missing", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() =>
			setup.commits.takeState(
				{
					project: "AP",
					commits: [
						commit(c2, [c1], { minute: 2 }),
						commit(c1, [], { minute: 1 }),
					],
					branches: [main(c2)],
				},
				api,
			),
		(error) => error instanceof CommitMissingError && error.commit === c1,
	);
	assert.deepEqual(setup.getEvents(), []);
});

test("a state whose branch stands at a commit the portal lacks is refused, and records nothing", () => {
	const setup = recordWithThreeCommits();
	const before = setup.getEvents();

	assert.throws(
		() =>
			setup.commits.takeState(
				{
					project: "AP",
					commits: [commit(c4, [c3], { minute: 4 })],
					branches: [main(c4), originMain(id("ee"))],
				},
				api,
			),
		(error) => error instanceof CommitMissingError && error.commit === id("ee"),
	);
	assert.deepEqual(setup.getEvents(), before);
});

test("the first commit that is missing is named: a parent before a branch's tip", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() =>
			setup.commits.takeState(
				{
					project: "AP",
					commits: [commit(c2, [id("f1"), id("f2")])],
					branches: [main(id("ee"))],
				},
				api,
			),
		(error) => error instanceof CommitMissingError && error.commit === id("f1"),
	);
});

test("a commit of another project is not one the portal has for this one", () => {
	const setup = recordWithThreeCommits();

	assert.throws(
		() =>
			setup.commits.takeState(
				{ project: "XY", commits: [], branches: [main(c1)] },
				api,
			),
		(error) => error instanceof CommitMissingError && error.commit === c1,
	);
});

test("the same commit in another project is another commit", () => {
	const setup = recordWithThreeCommits();

	setup.commits.takeState(
		{ project: "XY", commits: [commit(c1, [])], branches: [main(c1)] },
		api,
	);

	const ofXy = setup.commits.getAll("XY").map(({ id, state }) => [id, state]);
	assert.deepEqual(ofXy, [[c1, "not-pushed"]]);
	assert.equal(setup.getStates()[c1], "pushed");
});

test("a branch the state lacks is gone: the clone's first, then the remotes', each by name", () => {
	const setup = recordWithTwoProjects();
	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [])],
			branches: [
				{ name: "b", tip: c1 },
				{ name: "Z", tip: c1 },
				{ name: "a", remote: "origin", tip: c1 },
				{ name: "z", remote: "fork", tip: c1 },
				main(c1),
			],
		},
		api,
	);
	const before = setup.getEvents().length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c1)] },
		api,
	);

	assert.deepEqual(setup.getEvents().slice(before), [
		{ kind: "branch-moved", details: { name: "Z" } },
		{ kind: "branch-moved", details: { name: "b" } },
		{ kind: "branch-moved", details: { name: "z", remote: "fork" } },
		{ kind: "branch-moved", details: { name: "a", remote: "origin" } },
	]);
	assert.deepEqual(setup.commits.getRepository("AP").branches, [main(c1)]);
});

test("the branches that moved are recorded before the branches that are gone", () => {
	const setup = recordWithThreeCommits();
	const before = setup.getEvents().length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [originMain(c2)] },
		api,
	);

	assert.deepEqual(setup.getEvents().slice(before), [
		{
			kind: "branch-moved",
			details: { name: "main", remote: "origin", tip: c2 },
		},
		{ kind: "branch-moved", details: { name: "main" } },
	]);
});

test("a branch that is gone and comes back at the same commit is recorded again", () => {
	const setup = recordWithThreeCommits();
	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [originMain(c1)] },
		api,
	);
	const before = setup.getEvents().length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c3), originMain(c1)] },
		api,
	);

	assert.deepEqual(setup.getEvents().slice(before), [
		{ kind: "branch-moved", details: { name: "main", tip: c3 } },
	]);
});

test("a branch of the clone and a remote's branch of the same name are two branches", () => {
	const setup = recordWithThreeCommits();

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [main(c2), originMain(c1)] },
		api,
	);

	assert.deepEqual(setup.commits.getRepository("AP").branches, [
		main(c2),
		originMain(c1),
	]);
});

test("the branches are answered with the clone's first, then the remotes' by remote and by name", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [commit(c1, [])],
			branches: [
				originNext(c1),
				{ name: "main", remote: "fork", tip: c1 },
				originMain(c1),
				next(c1),
				main(c1),
			],
		},
		api,
	);

	assert.deepEqual(setup.commits.getRepository("AP").branches, [
		main(c1),
		next(c1),
		{ name: "main", remote: "fork", tip: c1 },
		originMain(c1),
		originNext(c1),
	]);
});

test("commits are listed newest first, and those of one time by the order they were recorded", () => {
	const setup = recordWithTwoProjects();

	// A rebase gives c2, c3 and c4 one time. c1 is older and recorded last.
	setup.commits.takeState(
		{
			project: "AP",
			commits: [
				commit(c4, [], { minute: 5 }),
				commit(c3, [c4], { minute: 5 }),
				commit(c2, [c3], { minute: 5 }),
				commit(c1, [], { minute: 1 }),
			],
			branches: [main(c2), next(c1)],
		},
		api,
	);

	const ids = setup.commits.getAll("AP").map((recorded) => recorded.id);
	assert.deepEqual(ids, [c2, c3, c4, c1]);
	assert.deepEqual(setup.commits.getRepository("AP").notPushed, [
		c1,
		c4,
		c3,
		c2,
	]);
	const recorded = setup.log
		.getEvents("AP")
		.flatMap((event) =>
			event.kind === "commit-recorded" ? [event.details.commit] : [],
		);
	assert.deepEqual(recorded, [c4, c3, c2, c1]);
});

test("a commit is answered with what is kept of it", () => {
	const setup = recordWithTwoProjects();

	setup.commits.takeState(
		{
			project: "AP",
			commits: [
				commit(c1, [], { minute: 3, message: "AP-1: a change\n\nMore." }),
			],
			branches: [main(c1)],
		},
		api,
	);

	const [recorded] = setup.commits.getAll("AP");
	assert.equal(recorded?.id, c1);
	assert.equal(recorded?.message, "AP-1: a change");
	assert.equal(recorded?.author, "Ada Lovelace");
	assert.equal(recorded?.at.toString(), "2026-12-05T10:03:00Z");
	assert.deepEqual(recorded?.branch, { name: "main" });
	assert.equal(recorded?.state, "not-pushed");
});

test("a project with no commit has none, and no branch", () => {
	const setup = recordWithTwoProjects();

	assert.deepEqual(setup.commits.getAll("AP"), []);
	assert.deepEqual(setup.commits.getRepository("AP"), {
		branches: [],
		notPushed: [],
		remotes: [],
	});
});

test("an unknown project is refused", () => {
	const setup = recordWithTwoProjects();

	assert.throws(
		() =>
			setup.commits.takeState(
				{ project: "NO", commits: [], branches: [] },
				api,
			),
		UnknownProjectError,
	);
	assert.throws(() => setup.commits.getAll("NO"), UnknownProjectError);
	assert.throws(() => setup.commits.getRepository("NO"), UnknownProjectError);
});

test("a branch has a commit that is reached only through a merge's second parent", () => {
	const setup = recordWithTwoProjects();
	const merge = id("ab");

	setup.commits.takeState(
		{
			project: "AP",
			commits: [
				commit(c1, [], { minute: 1 }),
				commit(c2, [c1], { minute: 2 }),
				commit(c3, [c1], { minute: 3 }),
				commit(merge, [c2, c3], { minute: 4 }),
			],
			branches: [main(merge), originMain(merge)],
		},
		api,
	);

	assert.deepEqual(setup.getStates(), {
		[c1]: "pushed",
		[c2]: "pushed",
		[c3]: "pushed",
		[merge]: "pushed",
	});
});

test("a branch that is gone is not recorded as gone again", () => {
	const setup = recordWithThreeCommits();
	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [originMain(c2)] },
		api,
	);
	const before = setup.getEvents().length;

	setup.commits.takeState(
		{ project: "AP", commits: [], branches: [originMain(c2)] },
		api,
	);

	assert.equal(setup.getEvents().length, before);
});

test("a fraction of a second is cut from a commit's time", () => {
	const setup = recordWithTwoProjects();
	const at = Temporal.Instant.from("2026-12-05T10:00:00.9Z");

	setup.commits.takeState(
		{
			project: "AP",
			commits: [{ ...commit(c1, []), at }],
			branches: [main(c1)],
		},
		api,
	);

	const [recorded] = setup.commits.getAll("AP");
	assert.equal(recorded?.at.toString(), "2026-12-05T10:00:00Z");
});
