import assert from "node:assert/strict";
import { test } from "node:test";
import { commitOf, idsInState, installedScene } from "./scene.ts";

test("a commit reaches the portal as not pushed, on the branch it was made on", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: the base");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.git(clone, "checkout", "-q", "-b", "zeta");
	await repositories.git(clone, "branch", "alpha");

	const commit = await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "branch", "-f", "alpha", commit);
	await repositories.send(clone);

	const recorded = await commitOf(portal, commit);
	assert.equal(recorded.state, "not-pushed");
	assert.deepEqual(recorded.branch, { name: "zeta" });
});

test("a push records one push", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const commit = await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);

	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.send(clone);

	const pushes = await portal.events("push-recorded");
	assert.deepEqual(
		pushes.map((push) => push.details),
		[{ commits: [commit], branches: [{ name: "main", remote: "origin" }] }],
	);
});

test("a push of two branches in one command records one push with both", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: the base");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.git(clone, "branch", "next");
	const onMain = await repositories.commit(clone, "AP-1: on main");
	await repositories.git(clone, "checkout", "-q", "next");
	const onNext = await repositories.commit(clone, "AP-1: on next");
	await repositories.send(clone);
	const pushesBefore = (await portal.events("push-recorded")).length;
	const statesBefore = portal.statesPosted();

	await repositories.git(clone, "push", "-q", "origin", "main", "next");
	await repositories.send(clone);

	const pushes = await portal.events("push-recorded");
	assert.deepEqual(
		pushes.slice(pushesBefore).map((push) => push.details),
		[
			{
				commits: [onMain, onNext],
				branches: [
					{ name: "main", remote: "origin" },
					{ name: "next", remote: "origin" },
				],
			},
		],
	);
	assert.equal(portal.statesPosted(), statesBefore + 1);
	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(
		branches.map((branch: { name: string; remote?: string }) => branch.remote),
		[undefined, undefined, "origin", "origin"],
	);
});

test("a commit and a push with nothing between them record the commit not pushed, then the push", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);

	const commit = await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.send(clone);

	const [recorded] = await portal.events("commit-recorded");
	assert.equal(recorded.details.arrivedPushed, undefined);
	const pushes = await portal.events("push-recorded");
	assert.deepEqual(
		pushes.map((push) => push.details.commits),
		[[commit]],
	);
});

test("an amend leaves the commit from before on no branch", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const before = await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);

	await repositories.git(
		clone,
		"commit",
		"-q",
		"--amend",
		"--allow-empty",
		"-m",
		"AP-1: amended",
	);
	await repositories.send(clone);

	assert.equal((await commitOf(portal, before)).state, "on-no-branch");
});

test("a rebase of three commits puts the new ones on their branch and leaves the old ones on no branch, as one state", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: the base");
	await repositories.git(clone, "checkout", "-q", "-b", "topic");
	const old = [
		await repositories.commit(clone, "AP-1: one"),
		await repositories.commit(clone, "AP-1: two"),
		await repositories.commit(clone, "AP-1: three"),
	];
	await repositories.git(clone, "checkout", "-q", "main");
	await repositories.commit(clone, "AP-1: main moves on");
	await repositories.git(clone, "checkout", "-q", "topic");
	await repositories.send(clone);
	const statesBefore = portal.statesPosted();

	await repositories.git(clone, "rebase", "-q", "main");
	await repositories.send(clone);

	assert.equal(portal.statesPosted(), statesBefore + 1);
	const rebased = await repositories.git(clone, "rev-list", "-3", "topic");
	for (const id of rebased.split("\n")) {
		assert.deepEqual((await commitOf(portal, id)).branch, { name: "topic" });
	}
	assert.deepEqual(
		(await idsInState(portal, "on-no-branch")).sort(),
		[...old].sort(),
	);
});

test("a fetch that brings commits records them as arrived pushed, with no push", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const other = await repositories.clone("other", "unused");
	const fetched = await repositories.commit(other, "AP-1: from elsewhere");
	await repositories.git(other, "push", "-q", "origin", "main");

	await repositories.git(clone, "fetch", "-q");
	await repositories.send(clone);

	const [recorded] = await portal.events("commit-recorded");
	assert.equal(recorded.details.commit, fetched);
	assert.equal(recorded.details.arrivedPushed, true);
	assert.deepEqual(await portal.events("push-recorded"), []);
});

test("a remote's branch pruned by a fetch, and a branch of the clone deleted, are gone from the portal", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "branch", "topic");
	await repositories.git(clone, "push", "-q", "origin", "main", "topic");
	const other = await repositories.clone("other", "unused");
	await repositories.git(other, "push", "-q", "origin", "--delete", "topic");
	await repositories.send(clone);

	await repositories.git(clone, "fetch", "-q", "--prune");
	await repositories.git(clone, "branch", "-q", "-D", "topic");
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(branches, [
		{ name: "main", tip: await repositories.git(clone, "rev-parse", "main") },
		{
			name: "main",
			remote: "origin",
			tip: await repositories.git(clone, "rev-parse", "main"),
		},
	]);
});

test("a commit on no branch, with HEAD detached, notes nothing", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "checkout", "-q", "--detach");
	await repositories.send(clone);
	const statesBefore = portal.statesPosted();

	await repositories.commit(clone, "AP-1: detached");
	await repositories.send(clone);

	assert.equal(portal.statesPosted(), statesBefore);
});

test("the pointer origin/HEAD is in no state", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.git(clone, "remote", "set-head", "origin", "main");

	await repositories.commit(clone, "AP-1: another");
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(
		branches.map((branch: { name: string }) => branch.name),
		["main", "main"],
	);
});

test("a remote's branch is split at the longest remote its name starts with", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const tip = await repositories.commit(clone, "AP-1: a change");
	// git remote add refuses team/a beside team, so they are configured as such.
	const remote = repositories.path("remote.git");
	await repositories.git(clone, "config", "remote.team.url", remote);
	await repositories.git(clone, "config", "remote.team/a.url", remote);

	await repositories.git(clone, "update-ref", "refs/remotes/team/a/main", tip);
	await repositories.send(clone);

	const { branches } = await portal.get("/projects/AP/repository");
	assert.ok(
		branches.some(
			(branch: { name: string; remote?: string }) =>
				branch.remote === "team/a" && branch.name === "main",
		),
	);
});

test("a commit in a worktree of the clone reaches the portal on the worktree's branch", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: the base");
	const worktree = repositories.path("worktree");
	await repositories.git(
		clone,
		"worktree",
		"add",
		"-q",
		"-b",
		"side",
		worktree,
	);

	const commit = await repositories.commit(worktree, "AP-1: in the worktree");
	await repositories.send(worktree);

	assert.deepEqual((await commitOf(portal, commit)).branch, { name: "side" });
});
