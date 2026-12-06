import assert from "node:assert/strict";
import { test } from "node:test";
import { CommitMissingError } from "../../src/record/commit-missing-error.ts";
import {
	type CommitRecord,
	commitId,
	main,
	next,
	originMain,
	originNext,
	recordWithTwoProjects,
	stateCommit,
} from "./commit-record.ts";

const [c1, c2, c3, c9] = [
	commitId("c1"),
	commitId("c2"),
	commitId("c3"),
	commitId("c9"),
];

// AP has c1, then c2 and c3 on main, none of them pushed.
function recordWithThreeCommitsNotPushed(): CommitRecord {
	const record = recordWithTwoProjects();
	record.takeState(
		[stateCommit(c1, []), stateCommit(c2, [c1]), stateCommit(c3, [c2])],
		[main(c3)],
	);
	return record;
}

function pushes(record: CommitRecord): readonly object[] {
	return record.getEvents("push-recorded").map((event) => {
		const { details } = event as { details: object };
		return details;
	});
}

test("a state that makes commits not pushed pushed records a push of them and of the remote's branch", () => {
	const record = recordWithThreeCommitsNotPushed();

	record.takeState([], [main(c3), originMain(c2)]);

	assert.deepEqual(pushes(record), [
		{ commits: [c1, c2], branches: [{ name: "main", remote: "origin" }] },
	]);
});

test("a push is the last event of its state, after the branches that moved and are gone", () => {
	const record = recordWithThreeCommitsNotPushed();
	record.takeState([], [main(c3), next(c1)]);

	record.takeState([], [main(c3), originMain(c3)]);

	const kinds = record.log
		.getEvents("AP")
		.slice(-3)
		.map((event) => event.kind);
	assert.deepEqual(kinds, ["branch-moved", "branch-moved", "push-recorded"]);
});

test("a push is an API caller's", () => {
	const record = recordWithThreeCommitsNotPushed();

	record.takeState([], [main(c3), originMain(c3)]);

	const push = record.log.getEvents("AP").at(-1);
	assert.equal(push?.kind, "push-recorded");
	assert.deepEqual(push?.actor, { kind: "api" });
});

test("a push has its commits in the order they were recorded, with no look at their time", () => {
	const record = recordWithTwoProjects();
	record.takeState(
		[
			stateCommit(c1, [], { at: "2026-12-05T10:05:00Z" }),
			stateCommit(c2, [c1], { at: "2026-12-05T10:01:00Z" }),
		],
		[main(c2)],
	);

	record.takeState([], [main(c2), originMain(c2)]);

	assert.deepEqual(pushes(record), [
		{ commits: [c1, c2], branches: [{ name: "main", remote: "origin" }] },
	]);
});

test("a push has the remotes' branches that have its commits, by remote and then by name as plain text", () => {
	const record = recordWithThreeCommitsNotPushed();
	const at = (name: string, remote: string) => ({ name, remote, tip: c3 });

	record.takeState(
		[],
		[main(c3), at("main", "upstream"), at("a", "origin"), at("Z", "origin")],
	);

	assert.deepEqual(pushes(record), [
		{
			commits: [c1, c2, c3],
			branches: [
				{ name: "Z", remote: "origin" },
				{ name: "a", remote: "origin" },
				{ name: "main", remote: "upstream" },
			],
		},
	]);
});

test("a remote's branch that has none of the commits pushed is not in the push", () => {
	const record = recordWithTwoProjects();
	record.takeState(
		[stateCommit(c1, []), stateCommit(c2, [c1])],
		[main(c2), originMain(c1)],
	);

	record.takeState([], [main(c2), originMain(c1), originNext(c2)]);

	assert.deepEqual(pushes(record), [
		{ commits: [c2], branches: [{ name: "next", remote: "origin" }] },
	]);
});

test("a commit that arrives pushed is no push", () => {
	const record = recordWithTwoProjects();

	record.takeState([stateCommit(c1, [])], [main(c1), originMain(c1)]);

	assert.deepEqual(pushes(record), []);
});

test("a commit the state brings is no push, though a remote's branch it moves has it", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], [main(c1)]);

	record.takeState([stateCommit(c2, [c1])], [main(c2), originMain(c2)]);

	assert.deepEqual(pushes(record), [
		{ commits: [c1], branches: [{ name: "main", remote: "origin" }] },
	]);
});

test("a commit that was pushed before the state is no push", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], [main(c1), originMain(c1)]);

	record.takeState([], [main(c1), originMain(c1), originNext(c1)]);

	assert.deepEqual(pushes(record), []);
});

test("a commit that was on no branch is no push, though a remote's branch has it after", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], []);

	record.takeState([], [originMain(c1)]);

	assert.deepEqual(pushes(record), []);
});

test("a commit pushed once, not pushed again when its remote's branch is gone, is not pushed a second time", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], [main(c1)]);
	record.takeState([], [main(c1), originMain(c1)]);
	record.takeState([], [main(c1)]);

	record.takeState([], [main(c1), originMain(c1)]);

	assert.equal(pushes(record).length, 1);
});

test("a commit that arrived pushed, not pushed again when its remote's branch is gone, is no push when a remote's branch has it again", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], [main(c1), originMain(c1)]);
	record.takeState([], [main(c1)]);

	record.takeState([], [main(c1), originMain(c1)]);

	assert.deepEqual(pushes(record), []);
});

test("a state that pushes one commit and brings its child that arrived pushed records a push of the first alone", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], [main(c1)]);

	record.takeState([stateCommit(c2, [c1])], [main(c1), originMain(c2)]);

	assert.deepEqual(pushes(record), [
		{ commits: [c1], branches: [{ name: "main", remote: "origin" }] },
	]);
});

test("a refused state records no push, and the same state sent again once it fits records it", () => {
	const record = recordWithThreeCommitsNotPushed();
	const branches = [main(c3), originMain(c3)];

	assert.throws(
		() => record.takeState([stateCommit(c9, [commitId("c8")])], branches),
		CommitMissingError,
	);
	assert.deepEqual(pushes(record), []);
	record.takeState([], branches);

	assert.deepEqual(pushes(record), [
		{ commits: [c1, c2, c3], branches: [{ name: "main", remote: "origin" }] },
	]);
});

test("a state that pushes no commit adds no push", () => {
	const record = recordWithThreeCommitsNotPushed();

	record.takeState([], [main(c3), next(c3)]);

	assert.deepEqual(pushes(record), []);
});

test("a commit that a remote's branch had before the state, though it never was in a push, is no push", () => {
	const record = recordWithTwoProjects();
	record.takeState([stateCommit(c1, [])], []);
	record.takeState([], [originMain(c1)]);

	record.takeState([], [originMain(c1), originNext(c1)]);

	assert.deepEqual(pushes(record), []);
});
