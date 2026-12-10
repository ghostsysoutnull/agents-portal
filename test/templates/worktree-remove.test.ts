import assert from "node:assert/strict";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { WorktreeClones } from "./worktree-clones.ts";

// An installed clone of origin and its worktree ui, made by hand.
async function scene(t: TestContext) {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	const ui = await clones.worktree(clone, "ui");
	return { clones, clone, ui };
}

async function branchesOf(clones: WorktreeClones, clone: string) {
	return (
		await clones.git(
			clone,
			"for-each-ref",
			"--format=%(refname:short)",
			"refs/heads/",
		)
	).split("\n");
}

test("removing removes the worktree and its branch, and says so", async (t) => {
	const { clones, clone, ui } = await scene(t);

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the worktree ui and its branch are removed.\n",
		stderr: "",
	});
	assert.equal(existsSync(ui), false);
	assert.deepEqual(await branchesOf(clones, clone), ["main"]);
});

test("with --json it answers the name, the branch and the head it had", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const head = await clones.git(ui, "rev-parse", "HEAD");

	const run = await clones.change(clone, ["remove", "ui", "--json"]);

	assert.deepEqual(JSON.parse(run.stdout), {
		removed: { name: "ui", branch: "ui", head: head.slice(0, 7) },
	});
});

test("a removal started inside the worktree it removes deletes its branch too", async (t) => {
	const { clones, clone, ui } = await scene(t);

	const run = await clones.change(ui, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(existsSync(ui), false);
	assert.deepEqual(await branchesOf(clones, clone), ["main"]);
});

test("a worktree whose folder is gone is forgotten, and its branch deleted", async (t) => {
	const { clones, clone, ui } = await scene(t);
	rmSync(ui, { recursive: true });

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(
		await clones
			.git(clone, "worktree", "list", "--porcelain")
			.then((list) => list.includes(ui)),
		false,
	);
	assert.deepEqual(await branchesOf(clones, clone), ["main"]);
});

test("a branch of the name that no worktree is on is removed alone", async (t) => {
	const { clones, clone } = await scene(t);
	await clones.git(clone, "branch", "left");

	const run = await clones.change(clone, ["remove", "left"]);

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the branch left is removed. It had no worktree.\n",
		stderr: "",
	});
	assert.deepEqual(await branchesOf(clones, clone), ["main", "ui"]);
});

test("a branch alone with a commit not pushed is refused", async (t) => {
	const { clones, clone } = await scene(t);
	await clones.git(clone, "switch", "-q", "-c", "left");
	await clones.repositories.commit(clone, "AP-2: not pushed");
	await clones.git(clone, "switch", "-q", "main");

	const run = await clones.change(clone, ["remove", "left"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "1 commit of left is not pushed.\n",
	});
});

test("with no worktree and no branch of the name, it is refused", async (t) => {
	const { clones, clone } = await scene(t);

	const run = await clones.change(clone, ["remove", "nothing"]);

	assert.equal(run.stderr, "There is no worktree nothing.\n");
});

test("a branch of the name on another worktree is refused, and that worktree is not changed", async (t) => {
	const { clones, clone } = await scene(t);
	const elsewhere = clones.path("elsewhere");
	await clones.git(clone, "worktree", "add", "-q", "-b", "side", elsewhere);
	const before = await clones.stateOf(clone);

	const run = await clones.change(clone, ["remove", "side"]);

	assert.equal(
		run.stderr,
		`The branch side is in use by the worktree at ${elsewhere}, which is not changed.\n`,
	);
	assert.equal(await clones.stateOf(clone), before);
});

test("a worktree with a commit not pushed is refused, and nothing changed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.repositories.commit(ui, "AP-2: not pushed");
	const before = await clones.stateOf(clone);

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "1 commit of ui is not pushed.\n",
	});
	assert.equal(await clones.stateOf(clone), before);
});

test("a worktree that git no longer reads while its folder is there is refused both, in list too", async (t) => {
	const { clones, clone, ui } = await scene(t);
	rmSync(join(ui, ".git"));
	const line = `Git no longer reads ${ui} as a worktree: gitdir file points to non-existent location. Look at it, then mend it or remove it at the terminal.`;

	const run = await clones.change(clone, ["remove", "ui"]);
	const listed = await clones.listed(clone, ui);

	assert.equal(run.stderr, `${line}\n`);
	assert.deepEqual(
		[listed.gone, listed.upToDateRefusal, listed.removeRefusal],
		[true, line, line],
	);
	assert.ok(existsSync(ui));
});

test("a broken .git in one worktree does not make list fail: that worktree is not read as one", async (t) => {
	const { clones, clone, ui } = await scene(t);
	writeFileSync(join(ui, ".git"), "garbage\n");

	const listed = await clones.listed(clone, ui);

	assert.deepEqual(
		[listed.gone, listed.notCommitted, listed.removeRefusal],
		[
			true,
			null,
			`Git no longer reads ${ui} as a worktree: invalid gitfile format: ${ui}/.git. Look at it, then mend it or remove it at the terminal.`,
		],
	);
});

test("in a clone whose remote was never fetched, a removal is refused for the commits the main branch lacks, and only for those", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");
	await clones.git(clone, "remote", "add", "origin", clones.path("never.git"));
	const atMain = await clones.worktree(clone, "at-main");
	const ahead = await clones.worktree(clone, "ahead");
	await clones.repositories.commit(ahead, "AP-2: not on main");

	const atMainListed = await clones.listed(clone, atMain);
	const aheadListed = await clones.listed(clone, ahead);

	assert.deepEqual(
		[atMainListed.removeRefusal, aheadListed.removeRefusal],
		[null, "1 commit of ahead is not pushed."],
	);
});

// A worktree ui with a submodule sub committed and pushed, its folder a
// repository of its own.
async function submoduleInUi(clones: WorktreeClones, ui: string) {
	const sub = join(ui, "sub");
	await clones.git(ui, "init", "-q", "-b", "main", sub);
	await clones.repositories.commit(sub, "AP-1: in the submodule");
	await clones.git(ui, "add", "sub");
	await clones.git(ui, "commit", "-q", "-m", "AP-1: a submodule");
	await clones.git(ui, "push", "-q", "origin", "ui");
	return sub;
}

const SUBMODULES =
	"It holds submodules, which git does not remove: remove it at the terminal with git worktree remove --force once its work is saved.";

test("a worktree with a submodule set up in it is refused removing, in list too, and may be brought up to date", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await submoduleInUi(clones, ui);

	const run = await clones.change(clone, ["remove", "ui"]);
	const listed = await clones.listed(clone, ui);

	assert.equal(run.stderr, `${SUBMODULES}\n`);
	assert.deepEqual(
		[listed.upToDateRefusal, listed.removeRefusal],
		[null, SUBMODULES],
	);
});

test("a worktree whose own git folder holds modules is refused removing", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const gitFolder = await clones.git(ui, "rev-parse", "--absolute-git-dir");
	mkdirSync(join(gitFolder, "modules"));

	const listed = await clones.listed(clone, ui);

	assert.equal(listed.removeRefusal, SUBMODULES);
});

test("a worktree whose submodule was never set up is removed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const sub = await submoduleInUi(clones, ui);
	rmSync(join(sub, ".git"), { recursive: true });

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(existsSync(ui), false);
});

test("when git refuses the removal and keeps the worktree, the run fails with git's line and the branch stays", async (t) => {
	const { clones, clone, ui } = await scene(t);

	const run = await clones.change(
		clone,
		["remove", "ui"],
		clones.gitThatFailsOn("worktree remove"),
	);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.equal(
		run.stderr,
		"git worktree failed: fatal: git cannot do it now\n",
	);
	assert.ok(existsSync(ui));
	assert.deepEqual(await branchesOf(clones, clone), ["main", "ui"]);
});

test("when git forgets the worktree but cannot delete all of its folder, it is removed with a warning, and its branch deleted", async (t) => {
	const { clones, clone, ui } = await scene(t);
	writeFileSync(join(clone, ".git", "info", "exclude"), "locked-away/\n");
	const lockedAway = join(ui, "locked-away");
	mkdirSync(lockedAway);
	writeFileSync(join(lockedAway, "kept.txt"), "");
	chmodSync(lockedAway, 0o555);

	const run = await clones.change(clone, ["remove", "ui"]);
	chmodSync(lockedAway, 0o755);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(
		run.stdout,
		`OK: the worktree ui and its branch are removed.\nGit could not delete all of ${ui}: error: failed to delete '${ui}': Permission denied. Delete what is left by hand.\n`,
	);
	assert.deepEqual(await branchesOf(clones, clone), ["main"]);
});
