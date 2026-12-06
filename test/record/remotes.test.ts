import assert from "node:assert/strict";
import { test } from "node:test";
import { CommitMissingError } from "../../src/record/commit-missing-error.ts";
import type { Branch } from "../../src/record/event.ts";
import {
	api,
	type CommitRecord,
	commitId,
	main,
	originMain,
	recordWithTwoProjects,
	type StateCommit,
	stateCommit,
} from "./commit-record.ts";

const [c1, c2, c9] = [commitId("c1"), commitId("c2"), commitId("c9")];

const ENGINE = "https://github.com/ada/engine";
const FORK = "https://github.com/grace/engine";

type Remote = { readonly name: string; readonly web: string };

const origin: Remote = { name: "origin", web: ENGINE };
const upstream: Remote = { name: "upstream", web: FORK };

const upstreamMain = (tip: string): Branch => ({
	name: "main",
	remote: "upstream",
	tip,
});

type State = {
	readonly commits?: readonly StateCommit[];
	readonly branches: readonly Branch[];
	readonly remotes?: readonly Remote[];
	readonly project?: string;
};

// Takes a state from an API caller, of AP unless another project is named.
// A state with no `remotes` is one of a script from before.
function take(record: CommitRecord, state: State): void {
	const { project = "AP", commits = [], ...rest } = state;
	record.commits.takeState({ project, commits, ...rest }, api);
}

// AP has c1 on main, not pushed, and no remote.
function recordWithOneCommit(): CommitRecord {
	const record = recordWithTwoProjects();
	take(record, { commits: [stateCommit(c1, [])], branches: [main(c1)] });
	return record;
}

// AP has c1 on main, pushed to origin, and origin's address on GitHub.
function recordWithOnePushedCommit(): CommitRecord {
	const record = recordWithOneCommit();
	take(record, { branches: [main(c1), originMain(c1)], remotes: [origin] });
	return record;
}

function remoteEvents(record: CommitRecord): readonly object[] {
	return record.getEvents("remote-recorded").map((event) => {
		const { details } = event as { details: object };
		return details;
	});
}

function eventCount(record: CommitRecord): number {
	return record.log.getEvents("AP").length;
}

// The web address of a commit, or "none".
function webOf(record: CommitRecord, commit: string, project = "AP"): string {
	const found = record.commits.getAll(project).find(({ id }) => id === commit);
	assert.ok(found, "the record has the commit");
	return found.web ?? "none";
}

test("a state records each remote the portal does not have, in the order given", () => {
	const record = recordWithOneCommit();

	take(record, { branches: [main(c1)], remotes: [upstream, origin] });

	assert.deepEqual(remoteEvents(record), [
		{ remote: "upstream", web: FORK },
		{ remote: "origin", web: ENGINE },
	]);
});

test("a remote's event comes last in its state, after the push", () => {
	const record = recordWithOneCommit();

	take(record, {
		commits: [stateCommit(c2, [c1])],
		branches: [main(c2), originMain(c2)],
		remotes: [origin],
	});

	const kinds = record.log
		.getEvents("AP")
		.slice(-5)
		.map((event) => event.kind);
	assert.deepEqual(kinds, [
		"commit-recorded",
		"branch-moved",
		"branch-moved",
		"push-recorded",
		"remote-recorded",
	]);
});

test("a state with the remotes the portal has adds no event", () => {
	const record = recordWithOnePushedCommit();
	const before = eventCount(record);

	take(record, { branches: [main(c1), originMain(c1)], remotes: [origin] });

	assert.equal(eventCount(record), before);
});

test("a remote with another address is recorded again, and it alone", () => {
	const record = recordWithOneCommit();
	take(record, { branches: [main(c1)], remotes: [origin, upstream] });

	take(record, {
		branches: [main(c1)],
		remotes: [{ name: "origin", web: FORK }, upstream],
	});

	assert.deepEqual(remoteEvents(record).slice(2), [
		{ remote: "origin", web: FORK },
	]);
});

test("an address that differs by a capital letter alone is another address", () => {
	const record = recordWithOnePushedCommit();
	const capital = "https://github.com/Ada/engine";

	take(record, {
		branches: [main(c1), originMain(c1)],
		remotes: [{ name: "origin", web: capital }],
	});

	assert.deepEqual(remoteEvents(record).at(-1), {
		remote: "origin",
		web: capital,
	});
});

test("a remote the state lacks is recorded with no address, after those it has, in the order of their names", () => {
	const record = recordWithOneCommit();
	take(record, {
		branches: [main(c1)],
		remotes: [
			{ name: "b", web: ENGINE },
			{ name: "a", web: ENGINE },
			{ name: "Z", web: ENGINE },
		],
	});

	take(record, { branches: [main(c1)], remotes: [origin] });

	assert.deepEqual(remoteEvents(record).slice(3), [
		{ remote: "origin", web: ENGINE },
		{ remote: "Z" },
		{ remote: "a" },
		{ remote: "b" },
	]);
});

test("a state with an empty list of remotes records each remote the portal has as gone", () => {
	const record = recordWithOnePushedCommit();

	take(record, { branches: [main(c1), originMain(c1)], remotes: [] });

	assert.deepEqual(remoteEvents(record).slice(1), [{ remote: "origin" }]);
	assert.deepEqual(record.commits.getRepository("AP").remotes, []);
});

test("a remote that is gone is not recorded as gone a second time", () => {
	const record = recordWithOnePushedCommit();
	take(record, { branches: [main(c1), originMain(c1)], remotes: [] });
	const before = eventCount(record);

	take(record, { branches: [main(c1), originMain(c1)], remotes: [] });

	assert.equal(eventCount(record), before);
});

test("a remote that is gone and comes back is recorded anew", () => {
	const record = recordWithOnePushedCommit();
	take(record, { branches: [main(c1), originMain(c1)], remotes: [] });

	take(record, { branches: [main(c1), originMain(c1)], remotes: [origin] });

	assert.deepEqual(remoteEvents(record), [
		{ remote: "origin", web: ENGINE },
		{ remote: "origin" },
		{ remote: "origin", web: ENGINE },
	]);
});

test("a state with no list of remotes leaves the remotes as they are", () => {
	const record = recordWithOnePushedCommit();
	const before = eventCount(record);

	take(record, { branches: [main(c1), originMain(c1)] });

	assert.equal(eventCount(record), before);
	assert.deepEqual(record.commits.getRepository("AP").remotes, [origin]);
});

test("a state that is refused for a missing commit records no remote", () => {
	const record = recordWithOneCommit();
	const before = eventCount(record);

	assert.throws(
		() => take(record, { branches: [main(c9)], remotes: [origin] }),
		CommitMissingError,
	);

	assert.equal(eventCount(record), before);
	assert.deepEqual(record.commits.getRepository("AP").remotes, []);
});

test("the repository has its remotes in the order of their names, without those that are gone", () => {
	const record = recordWithOneCommit();
	take(record, {
		branches: [main(c1)],
		remotes: [upstream, { name: "a", web: ENGINE }, origin],
	});

	take(record, { branches: [main(c1)], remotes: [upstream, origin] });

	assert.deepEqual(record.commits.getRepository("AP").remotes, [
		origin,
		upstream,
	]);
});

test("a project with no remote has an empty list of them", () => {
	const record = recordWithOneCommit();

	assert.deepEqual(record.commits.getRepository("AP").remotes, []);
});

test("the remotes of one project are not those of another", () => {
	const record = recordWithOnePushedCommit();

	take(record, {
		project: "XY",
		commits: [stateCommit(c1, [])],
		branches: [main(c1), originMain(c1)],
	});

	assert.deepEqual(record.commits.getRepository("XY").remotes, []);
	assert.equal(webOf(record, c1, "XY"), "none");
	assert.equal(webOf(record, c1), `${ENGINE}/commit/${c1}`);
});

test("a pushed commit has the address of its page on GitHub, and one not pushed has none", () => {
	const record = recordWithOnePushedCommit();

	take(record, {
		commits: [stateCommit(c2, [c1])],
		branches: [main(c2), originMain(c1)],
		remotes: [origin],
	});

	assert.equal(webOf(record, c1), `${ENGINE}/commit/${c1}`);
	assert.equal(webOf(record, c2), "none");
});

test("a commit no longer on a branch has no address", () => {
	const record = recordWithOnePushedCommit();

	take(record, { branches: [], remotes: [origin] });

	assert.equal(webOf(record, c1), "none");
});

test("a commit pushed to a remote that has no address has none", () => {
	const record = recordWithOneCommit();

	take(record, {
		branches: [main(c1), upstreamMain(c1)],
		remotes: [origin],
	});

	assert.equal(webOf(record, c1), "none");
});

test("a commit on two remotes has the address of the first by name that has one", () => {
	const record = recordWithOneCommit();

	take(record, {
		branches: [main(c1), upstreamMain(c1), originMain(c1)],
		remotes: [upstream, origin],
	});

	assert.equal(webOf(record, c1), `${ENGINE}/commit/${c1}`);
});

test("a commit on two remotes, the first of which has no address, has that of the second", () => {
	const record = recordWithOneCommit();

	take(record, {
		branches: [main(c1), originMain(c1), upstreamMain(c1)],
		remotes: [upstream],
	});

	assert.equal(webOf(record, c1), `${FORK}/commit/${c1}`);
});

test("a commit loses its address when its remote's address is gone, and gets the new one when it changes", () => {
	const record = recordWithOnePushedCommit();
	const branches = [main(c1), originMain(c1)];

	take(record, { branches, remotes: [] });
	const gone = webOf(record, c1);
	take(record, { branches, remotes: [{ name: "origin", web: FORK }] });

	assert.deepEqual([gone, webOf(record, c1)], ["none", `${FORK}/commit/${c1}`]);
});

test("a work item's commits have the address too", () => {
	const record = recordWithTwoProjects();
	take(record, {
		commits: [stateCommit(c1, [], { message: "AP-1: a change" })],
		branches: [main(c1), originMain(c1)],
		remotes: [origin],
	});

	const [commit] = record.commits.getOfWorkItem("AP-1");

	assert.equal(commit?.web, `${ENGINE}/commit/${c1}`);
});

// The entry of the feed for a commit, without its time.
function feedEntryOf(record: CommitRecord, commit: string) {
	const entry = record.activityFeed
		.getOf("AP")
		.find((candidate) => candidate.commit === commit);
	assert.ok(entry, "the feed has the commit");
	const { at: _at, ...rest } = entry;
	return rest;
}

test("the feed's entry of a commit that is not pushed has no address", () => {
	const record = recordWithOneCommit();
	take(record, { branches: [main(c1)], remotes: [origin] });

	assert.deepEqual(feedEntryOf(record, c1), {
		what: "commit-recorded",
		commit: c1,
		message: "A change",
		author: "Ada Lovelace",
		branch: { name: "main" },
		namesNoWorkItem: true,
	});
});

test("the feed's entry of a commit gains the address once the commit is pushed", () => {
	const record = recordWithOneCommit();

	take(record, { branches: [main(c1), originMain(c1)], remotes: [origin] });

	assert.deepEqual(feedEntryOf(record, c1), {
		what: "commit-recorded",
		commit: c1,
		message: "A change",
		author: "Ada Lovelace",
		branch: { name: "main" },
		namesNoWorkItem: true,
		web: `${ENGINE}/commit/${c1}`,
	});
});

test("a remote's event is no entry of the feed", () => {
	const record = recordWithOneCommit();
	const before = record.activityFeed.getOf("AP").length;

	take(record, { branches: [main(c1)], remotes: [origin] });

	assert.equal(record.activityFeed.getOf("AP").length, before);
});

test("a remote's event is recorded as done by a caller of the API", () => {
	const record = recordWithOneCommit();

	take(record, { branches: [main(c1)], remotes: [origin] });

	const recorded = record.log
		.getEvents("AP")
		.filter((event) => event.kind === "remote-recorded");
	assert.deepEqual(
		recorded.map((event) => event.actor),
		[{ kind: "api" }],
	);
});

test("the feed's entry of a commit loses the address when its remote is gone", () => {
	const record = recordWithOnePushedCommit();

	take(record, { branches: [main(c1), originMain(c1)], remotes: [] });

	assert.equal("web" in feedEntryOf(record, c1), false);
});

test("the feed's entries of a push and of commits that arrived pushed gain no address", () => {
	const record = recordWithOnePushedCommit();

	take(record, {
		commits: [stateCommit(c2, [c1])],
		branches: [main(c2), originMain(c2)],
		remotes: [origin],
	});

	const others = record.activityFeed
		.getOf("AP")
		.filter(({ what }) =>
			["push-recorded", "commits-arrived-pushed"].includes(what),
		)
		.map(({ at: _at, ...rest }) => rest);
	assert.deepEqual(others, [
		{ what: "commits-arrived-pushed", count: 1 },
		{
			what: "push-recorded",
			count: 1,
			branches: [{ name: "main", remote: "origin" }],
		},
	]);
});
