import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { WorktreeClones } from "./worktree-clones.ts";

const LOCKED = "It is locked: unlock it with git worktree unlock.";
const NO_BRANCH = "A worktree with no branch is not changed.";

// A clone of origin with origin/main as its main branch, and its worktree ui
// with nothing to refuse.
async function cloneWithWorktree(t: TestContext) {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/main");
	const ui = await clones.worktree(clone, "ui");
	return { clones, clone, ui };
}

// The worktree's two refusals: bringing it up to date, and removing it.
async function refusalsOf(
	clones: WorktreeClones,
	clone: string,
	folder: string,
): Promise<[string | null, string | null]> {
	const listed = await clones.listed(clone, folder);
	return [listed.upToDateRefusal, listed.removeRefusal];
}

test("a worktree with nothing to refuse has no refusal", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);

	assert.deepEqual(await refusalsOf(clones, clone, ui), [null, null]);
});

test("with no main branch named, both are refused, the main folder too", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	const ui = await clones.worktree(clone, "ui");
	const line = "No main branch is named: run install.";

	assert.deepEqual(await refusalsOf(clones, clone, clone), [line, line]);
	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("with a main branch that is not there, both are refused", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.nameMainBranch(clone, "origin/gone");
	const line =
		"The main branch origin/gone is not there: run install again with --main-branch.";

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a worktree whose name is the main branch's last part is refused both", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const named = `${clone}-main`;
	await clones.git(clone, "worktree", "add", "-q", "--detach", named);
	const line =
		"A name is lower-case letters, digits and dashes, and not the main branch's.";

	assert.deepEqual(await refusalsOf(clones, clone, named), [line, line]);
});

test("the main folder is refused both", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const line = "The main folder is not changed.";

	assert.deepEqual(await refusalsOf(clones, clone, clone), [line, line]);
});

test("a worktree with no name is refused both, whatever else holds of it", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const elsewhere = clones.path("elsewhere");
	await clones.git(clone, "worktree", "add", "-q", "--detach", elsewhere);
	await clones.git(clone, "worktree", "lock", elsewhere);
	const line = "This worktree was not made under a name.";

	assert.deepEqual(await refusalsOf(clones, clone, elsewhere), [line, line]);
});

test("a locked worktree is refused both", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.git(clone, "worktree", "lock", ui);

	assert.deepEqual(await refusalsOf(clones, clone, ui), [LOCKED, LOCKED]);
});

test("a worktree whose folder is gone is refused bringing up to date, and may be removed", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	rmSync(ui, { recursive: true });

	assert.deepEqual(await refusalsOf(clones, clone, ui), [
		"Its folder is gone: remove it.",
		null,
	]);
});

test("a worktree whose folder is gone is still refused removing for its commits not pushed", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.repositories.commit(ui, "AP-2: not pushed");
	rmSync(ui, { recursive: true });

	const [, removeRefusal] = await refusalsOf(clones, clone, ui);

	assert.equal(removeRefusal, "1 commit of ui is not pushed.");
});

test("a worktree in a rebase is refused both", async (t) => {
	const clones = new WorktreeClones(t);
	const { clone, ui } = await clones.worktreeInRebase();
	await clones.nameMainBranch(clone, "main");
	const line =
		"A rebase is under way there: finish it with git rebase --continue, or undo it with git rebase --abort.";

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a detached worktree is refused both", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const detached = `${clone}-detached`;
	await clones.git(clone, "worktree", "add", "-q", "--detach", detached);

	assert.deepEqual(await refusalsOf(clones, clone, detached), [
		NO_BRANCH,
		NO_BRANCH,
	]);
});

test("a worktree on another branch than its name is refused both", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.git(ui, "switch", "-q", "-c", "other");
	const line = "It is not on its branch ui.";

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a worktree with 1 file not committed is refused both", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	writeFileSync(join(ui, "new.txt"), "");
	const line = "1 file there is not committed.";

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a worktree with 1,000 files not committed is refused both, with the thousands separated", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	mkdirSync(join(ui, "many"));
	for (let number = 0; number < 1000; number += 1) {
		writeFileSync(join(ui, "many", `${number}.txt`), "");
	}
	const line = "1,000 files there are not committed.";

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a worktree with 1 commit not pushed is refused removing, and may be brought up to date", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.repositories.commit(ui, "AP-2: not pushed");

	assert.deepEqual(await refusalsOf(clones, clone, ui), [
		null,
		"1 commit of ui is not pushed.",
	]);
});

test("a worktree with 2 commits not pushed is refused removing", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.repositories.commit(ui, "AP-2: one");
	await clones.repositories.commit(ui, "AP-2: two");

	const [, removeRefusal] = await refusalsOf(clones, clone, ui);

	assert.equal(removeRefusal, "2 commits of ui are not pushed.");
});

test("in a clone with no remote, a removal is refused for the commits the main branch lacks, and only for those", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");
	const atMain = await clones.worktree(clone, "at-main");
	const ahead = await clones.worktree(clone, "ahead");
	await clones.repositories.commit(ahead, "AP-2: not on main");

	const atMainListed = await clones.listed(clone, atMain);
	const aheadListed = await clones.listed(clone, ahead);

	assert.deepEqual(
		[atMainListed.notPushed, atMainListed.removeRefusal],
		[1, null],
	);
	assert.deepEqual(
		[aheadListed.notPushed, aheadListed.removeRefusal],
		[2, "1 commit of ahead is not pushed."],
	);
});

test("the first rule that holds gives the line: a locked worktree with no branch and a new file is refused as locked", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const detached = `${clone}-detached`;
	await clones.git(clone, "worktree", "add", "-q", "--detach", detached);
	writeFileSync(join(detached, "new.txt"), "");
	await clones.git(clone, "worktree", "lock", detached);

	assert.deepEqual(await refusalsOf(clones, clone, detached), [LOCKED, LOCKED]);
});

// The file a making writes while git makes the worktree.
function leaveMakingFile(clone: string, name: string): void {
	const ownFolder = join(clone, ".git", "agents-portal-worktrees");
	mkdirSync(ownFolder, { recursive: true });
	writeFileSync(join(ownFolder, `${name}.making`), "");
}

test("a worktree locked initializing with NAME.making is refused both as a making cut short, not as locked", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.git(clone, "worktree", "lock", "--reason", "initializing", ui);
	leaveMakingFile(clone, "ui");
	const line = `A making of ui was cut short: look at ${ui}, then remove it with git worktree remove -f -f ${ui} before you make it again.`;

	assert.deepEqual(await refusalsOf(clones, clone, ui), [line, line]);
});

test("a worktree locked initializing with no NAME.making is refused both as locked", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	await clones.git(clone, "worktree", "lock", "--reason", "initializing", ui);

	assert.deepEqual(await refusalsOf(clones, clone, ui), [LOCKED, LOCKED]);
});

test("NAME.making beside a worktree that is not locked refuses nothing", async (t) => {
	const { clones, clone, ui } = await cloneWithWorktree(t);
	leaveMakingFile(clone, "ui");

	assert.deepEqual(await refusalsOf(clones, clone, ui), [null, null]);
});

test("a worktree with no name that git no longer reads is refused both as one with no name", async (t) => {
	const { clones, clone } = await cloneWithWorktree(t);
	const elsewhere = clones.path("elsewhere");
	await clones.git(clone, "worktree", "add", "-q", "--detach", elsewhere);
	rmSync(join(elsewhere, ".git"));
	const line = "This worktree was not made under a name.";

	assert.deepEqual(await refusalsOf(clones, clone, elsewhere), [line, line]);
});
