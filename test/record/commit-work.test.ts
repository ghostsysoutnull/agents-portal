import assert from "node:assert/strict";
import { test } from "node:test";
import {
	api,
	type CommitRecord,
	commitId,
	main,
	next,
	originMain,
	recordWithTwoProjects,
	stateCommit,
} from "./commit-record.ts";

const [c1, c2, c3] = [commitId("c1"), commitId("c2"), commitId("c3")];

const TEN = "2026-12-05T10:00:00Z";

// AP's one commit c1, made at the time given, with the message given.
function withCommit(
	record: CommitRecord,
	message: string,
	at = TEN,
): CommitRecord {
	record.takeState([stateCommit(c1, [], { message, at })], [main(c1)]);
	return record;
}

function onlyCommit(record: CommitRecord, project = "AP") {
	const [commit] = record.commits.getAll(project);
	assert.ok(commit);
	return commit;
}

// The session given claims the work item given at the time given.
function claimAt(
	record: CommitRecord,
	{ item, session, at }: { item: string; session: number; at: string },
): void {
	record.setTime(at);
	record.claims.begin({ item, session });
}

function handOffAt(record: CommitRecord, session: number, at: string): void {
	record.setTime(at);
	record.handoffs.record({
		project: "AP",
		session,
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	});
}

test("a commit's work items are the ids it names that are work items of the project, in the order named", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-3, AP-1 and AP-99");

	assert.deepEqual(onlyCommit(record).workItems, [
		{ id: "AP-3", kind: "task", title: "Task 3 of AP" },
		{ id: "AP-1", kind: "task", title: "Task 1 of AP" },
	]);
});

test("a commit's work items are as they are now", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-1: a change");

	record.workItems.edit(
		{ item: "AP-1", title: "Renamed", kind: "defect" },
		api,
	);

	assert.deepEqual(onlyCommit(record).workItems, [
		{ id: "AP-1", kind: "defect", title: "Renamed" },
	]);
});

test("a commit that names a work item is not marked", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-1: a change");

	assert.equal("namesNoWorkItem" in onlyCommit(record), false);
});

test("a commit whose ids are no work item of the project is marked", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-99: a change");

	const commit = onlyCommit(record);
	assert.deepEqual(commit.workItems, []);
	assert.equal(commit.namesNoWorkItem, true);
});

test("a commit that names no id is marked", () => {
	const record = withCommit(recordWithTwoProjects(), "A change");

	assert.equal(onlyCommit(record).namesNoWorkItem, true);
});

test("a commit's session is the session that held its work item at the commit's time", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:50:00Z" });

	withCommit(record, "AP-1: a change");

	assert.equal(onlyCommit(record).session, 2);
});

test("a commit made before the claim began has no session", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T10:10:00Z" });

	withCommit(record, "AP-1: a change");

	assert.equal("session" in onlyCommit(record), false);
});

test("a commit made after the claim ended has no session", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:40:00Z" });
	handOffAt(record, 2, "2026-12-05T09:50:00Z");

	withCommit(record, "AP-1: a change");

	assert.equal("session" in onlyCommit(record), false);
});

test("a commit whose work item has no claim has no session", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-1: a change");

	assert.equal("session" in onlyCommit(record), false);
});

test("a commit's session is that of the claim that covered its time, of the claims its work item had", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 1, at: "2026-12-05T09:40:00Z" });
	handOffAt(record, 1, "2026-12-05T09:50:00Z");
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:55:00Z" });
	record.takeState(
		[
			stateCommit(c1, [], { message: "AP-1", at: "2026-12-05T09:45:00Z" }),
			stateCommit(c2, [c1], { message: "AP-1", at: "2026-12-05T10:00:00Z" }),
		],
		[main(c2)],
	);

	const sessions = record.commits
		.getAll("AP")
		.map(({ id, session }) => [id, session]);

	assert.deepEqual(sessions, [
		[c2, 2],
		[c1, 1],
	]);
});

test("of two work items held by two sessions, the first one named gives the session", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 1, at: "2026-12-05T09:30:00Z" });
	claimAt(record, { item: "AP-2", session: 2, at: "2026-12-05T09:40:00Z" });

	withCommit(record, "AP-2 and AP-1");

	assert.equal(onlyCommit(record).session, 2);
});

test("a work item named that no claim covers is passed over for the next one", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-2", session: 2, at: "2026-12-05T09:30:00Z" });

	withCommit(record, "AP-1 and AP-2");

	assert.equal(onlyCommit(record).session, 2);
});

test("a claim that ends within the commit's second does not cover the commit", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:40:00Z" });
	handOffAt(record, 2, "2026-12-05T10:00:00.900Z");

	withCommit(record, "AP-1", "2026-12-05T10:00:00Z");

	assert.equal("session" in onlyCommit(record), false);
});

test("a claim that ends in the second after the commit's covers the commit", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:40:00Z" });
	handOffAt(record, 2, "2026-12-05T10:00:01Z");

	withCommit(record, "AP-1", "2026-12-05T10:00:00Z");

	assert.equal(onlyCommit(record).session, 2);
});

test("a claim that begins within the commit's second covers the commit", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T10:00:00.900Z" });

	withCommit(record, "AP-1", "2026-12-05T10:00:00Z");

	assert.equal(onlyCommit(record).session, 2);
});

test("a claim that begins and ends within one second covers no commit", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T10:00:00.100Z" });
	handOffAt(record, 2, "2026-12-05T10:00:00.900Z");

	withCommit(record, "AP-1", "2026-12-05T10:00:00Z");

	assert.equal("session" in onlyCommit(record), false);
});

test("an id of another project's commit is matched with that project's claims alone", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-5", session: 1, at: "2026-12-05T09:30:00Z" });
	record.commits.takeState(
		{
			project: "XY",
			commits: [stateCommit(c1, [], { message: "XY-5 and AP-5" })],
			branches: [main(c1)],
		},
		api,
	);

	const commit = onlyCommit(record, "XY");

	assert.deepEqual(commit.workItems, [
		{ id: "XY-5", kind: "task", title: "Task 5 of XY" },
	]);
	assert.equal("session" in commit, false);
});

test("an id of this project in another project's commit is no name", () => {
	const record = recordWithTwoProjects();
	record.commits.takeState(
		{
			project: "XY",
			commits: [stateCommit(c1, [], { message: "AP-5: a change" })],
			branches: [main(c1)],
		},
		api,
	);

	assert.equal(onlyCommit(record, "XY").namesNoWorkItem, true);
});

test("a commit made after its session's last sign of life loses the session once the session is found dead", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 2, at: "2026-12-05T09:50:00Z" });
	withCommit(record, "AP-1", "2026-12-05T10:00:00Z");
	record.setTime("2026-12-05T10:15:00Z");
	const whileHeld = onlyCommit(record).session;

	record.setTime("2026-12-05T10:21:00Z");

	assert.equal(whileHeld, 2);
	assert.equal("session" in onlyCommit(record), false);
});

test("a work item's commits are those that name it, oldest first, with their work items and session", () => {
	const record = recordWithTwoProjects();
	claimAt(record, { item: "AP-1", session: 1, at: "2026-12-05T09:30:00Z" });
	record.takeState(
		[
			stateCommit(c1, [], { message: "AP-1", at: "2026-12-05T10:02:00Z" }),
			stateCommit(c2, [c1], { message: "AP-2", at: "2026-12-05T10:03:00Z" }),
			stateCommit(c3, [c2], {
				message: "AP-2 and AP-1",
				at: "2026-12-05T10:01:00Z",
			}),
		],
		[main(c3)],
	);

	const commits = record.commits
		.getOfWorkItem("AP-1")
		.map(({ id, workItems, session }) => ({
			id,
			workItems: workItems.map((workItem) => workItem.id),
			session,
		}));

	assert.deepEqual(commits, [
		{ id: c3, workItems: ["AP-2", "AP-1"], session: 1 },
		{ id: c1, workItems: ["AP-1"], session: 1 },
	]);
});

test("a work item no commit names has no commits", () => {
	const record = withCommit(recordWithTwoProjects(), "AP-1");

	assert.deepEqual(record.commits.getOfWorkItem("AP-2"), []);
});

test("the commits not pushed are counted once, and under each branch of the clone that has any, by name as plain text", () => {
	const record = recordWithTwoProjects();
	const branch = (name: string, tip: string) => ({ name, tip });

	record.takeState(
		[stateCommit(c1, []), stateCommit(c2, [c1]), stateCommit(c3, [c1])],
		[branch("main", c2), branch("a", c3), branch("Z", c2), originMain(c1)],
	);

	assert.deepEqual(record.commits.findNotPushed("AP"), {
		count: 2,
		branches: [
			{ name: "Z", count: 1 },
			{ name: "a", count: 1 },
			{ name: "main", count: 1 },
		],
	});
});

test("one commit that two branches of the clone have counts once in all, and once under each", () => {
	const record = recordWithTwoProjects();

	record.takeState([stateCommit(c1, [])], [main(c1), next(c1)]);

	assert.deepEqual(record.commits.findNotPushed("AP"), {
		count: 1,
		branches: [
			{ name: "main", count: 1 },
			{ name: "next", count: 1 },
		],
	});
});

test("with every commit pushed none is counted as not pushed", () => {
	const record = recordWithTwoProjects();

	record.takeState([stateCommit(c1, [])], [main(c1), originMain(c1)]);

	assert.deepEqual(record.commits.findNotPushed("AP"), {
		count: 0,
		branches: [],
	});
});

test("with every commit on no branch none is counted as not pushed", () => {
	const record = recordWithTwoProjects();

	record.takeState([stateCommit(c1, []), stateCommit(c2, [c1])], []);

	assert.deepEqual(record.commits.findNotPushed("AP"), {
		count: 0,
		branches: [],
	});
});

test("a project with no commit has no count of commits not pushed", () => {
	const record = recordWithTwoProjects();

	assert.equal(record.commits.findNotPushed("AP"), undefined);
});
