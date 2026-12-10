import assert from "node:assert/strict";
import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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

function short(commit: string): string {
	return commit.slice(0, 7);
}

// The worktree ui with a commit of its own on same.txt, and origin's main
// with another on the same file.
async function conflictInUi(clones: WorktreeClones, clone: string, ui: string) {
	await clones.commitFile(ui, "same.txt", "from ui");
	await clones.commitFile(clone, "same.txt", "from main");
	await clones.git(clone, "push", "-q", "origin", "main");
	return clones.git(ui, "rev-parse", "HEAD");
}

test("bringing up to date writes the branch's commits anew on the main branch, as it was fetched, and says from and to", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.commitFile(ui, "ui.txt", "from ui");
	const before = await clones.git(ui, "rev-parse", "HEAD");
	const pushed = await clones.pushToOriginFromElsewhere("main.txt");

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	const after = await clones.git(ui, "rev-parse", "HEAD");
	assert.equal(await clones.git(ui, "rev-parse", "HEAD~1"), pushed);
	assert.equal(
		run.stdout.split("\n")[0],
		`OK: the worktree ui is brought up to date, from ${short(before)} to ${short(after)}.`,
	);
	assert.equal(run.code, 0);
});

test("a worktree up to date already says so, with its head", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const head = await clones.git(ui, "rev-parse", "HEAD");

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.equal(
		run.stdout.split("\n")[0],
		`OK: the worktree ui was up to date already, at ${short(head)}.`,
	);
});

test("with --json it answers the worktree as list has it, from and to, and its steps", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const before = await clones.git(ui, "rev-parse", "HEAD");
	await clones.pushToOriginFromElsewhere("main.txt");

	const run = await clones.change(clone, ["bring-up-to-date", "ui", "--json"]);

	const answer = JSON.parse(run.stdout);
	const after = await clones.git(ui, "rev-parse", "HEAD");
	assert.deepEqual(
		[answer.worktree, answer.from, answer.to, answer.steps],
		[await clones.listed(clone, ui), short(before), short(after), "none"],
	);
});

test("a conflict with --undo-conflict is undone, and refused with its files", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const uiCommit = await conflictInUi(clones, clone, ui);

	const run = await clones.change(clone, [
		"bring-up-to-date",
		"ui",
		"--undo-conflict",
	]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"The branch ui does not fit on origin/main, in same.txt. Bring it up to date at the terminal to settle the conflict there.\n",
	});
	assert.equal(await clones.git(ui, "rev-parse", "HEAD"), uiCommit);
	assert.equal((await clones.listed(clone, ui)).upToDateRefusal, null);
});

test("a conflict from the terminal stops there, says how to go on, and ends with 1", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await conflictInUi(clones, clone, ui);

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"The branch ui does not fit on origin/main, in same.txt. Settle it there with git rebase --continue, or undo it with git rebase --abort.\n",
	});
	assert.match(
		(await clones.listed(clone, ui)).upToDateRefusal,
		/^A rebase is under way there/,
	);
});

test("a pre-rebase hook that refuses is a failure with git's line, not a conflict", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.commitFile(ui, "ui.txt", "from ui");
	await clones.pushToOriginFromElsewhere("main.txt");
	const hook = join(clone, ".git", "hooks", "pre-rebase");
	writeFileSync(hook, "#!/bin/sh\necho 'no rebase here' >&2\nexit 1\n");
	chmodSync(hook, 0o755);

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, /^git rebase failed: no rebase here/);
	assert.equal((await clones.listed(clone, ui)).upToDateRefusal, null);
});

test("it runs from a folder inside the worktree too", async (t) => {
	const { clones, ui } = await scene(t);
	const inside = join(ui, "deep");
	mkdirSync(inside);

	const run = await clones.change(inside, ["bring-up-to-date", "ui"]);

	assert.equal(run.code, 0, run.stderr);
});

for (const [rule, arrange, line] of [
	[
		"no worktree of that name",
		(clones: WorktreeClones, clone: string) =>
			clones.git(clone, "branch", "other"),
		"There is no worktree other.",
	],
	[
		"a locked worktree",
		(clones: WorktreeClones, clone: string) =>
			clones.git(clone, "worktree", "lock", `${clone}-ui`),
		"It is locked: unlock it with git worktree unlock.",
	],
	[
		"a worktree whose folder is gone",
		async (_clones: WorktreeClones, clone: string) =>
			rmSync(`${clone}-ui`, { recursive: true }),
		"Its folder is gone: remove it.",
	],
	[
		"a worktree with a file not committed",
		async (_clones: WorktreeClones, clone: string) =>
			writeFileSync(join(`${clone}-ui`, "new.txt"), ""),
		"1 file there is not committed.",
	],
	[
		"a worktree on another branch than its name",
		(clones: WorktreeClones, clone: string) =>
			clones.git(`${clone}-ui`, "switch", "-q", "-c", "elsewhere"),
		"It is not on its branch ui.",
	],
] as const) {
	test(`bringing up to date refuses ${rule}, and changes nothing`, async (t) => {
		const { clones, clone } = await scene(t);
		await arrange(clones, clone);
		const name = rule === "no worktree of that name" ? "other" : "ui";
		const before = await clones.stateOf(clone);

		const run = await clones.change(clone, ["bring-up-to-date", name]);

		assert.deepEqual(run, { code: 1, stdout: "", stderr: `${line}\n` });
		assert.equal(await clones.stateOf(clone), before);
	});
}

test("a making cut short refuses bringing up to date, in the script and in list alike", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.git(clone, "worktree", "lock", "--reason", "initializing", ui);
	const ownFolder = join(clone, ".git", "agents-portal-worktrees");
	mkdirSync(ownFolder);
	writeFileSync(join(ownFolder, "ui.making"), "");
	const line = `A making of ui was cut short: look at ${ui}, then remove it with git worktree remove -f -f ${ui} before you make it again.`;

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);
	const listed = await clones.listed(clone, ui);

	assert.equal(run.stderr, `${line}\n`);
	assert.deepEqual(
		[listed.upToDateRefusal, listed.removeRefusal],
		[line, line],
	);
});
