import assert from "node:assert/strict";
import { test } from "node:test";
import { SampleScriptRunner } from "../../src/worktrees/sample-script-runner.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";

const MAIN = "/home/me/project";

function sampleScript(): WorktreeScript {
	const runner = new SampleScriptRunner();
	return new WorktreeScript({ list: runner, change: runner });
}

test("list names the clone in the folder it runs in, with the main branch main, and its main folder first", async () => {
	const script = sampleScript();

	const { clone, worktrees } = await script.list(MAIN);

	assert.deepEqual(clone, {
		folder: MAIN,
		mainBranch: "main",
		lastFetch: null,
		changing: false,
	});
	assert.deepEqual(
		worktrees.map(({ folder, main }) => ({ folder, main })),
		[{ folder: MAIN, main: true }],
	);
});

test("a made worktree stands beside the main folder on its branch of its name, and list names it after", async () => {
	const script = sampleScript();

	const made = await script.make(MAIN, "ui");
	const { worktrees } = await script.list(MAIN);

	assert.equal(made.worktree.folder, `${MAIN}-ui`);
	assert.equal(made.worktree.branch, "ui");
	assert.equal(made.steps, "none");
	assert.deepEqual(
		worktrees.map(({ name }) => name),
		[null, "ui"],
	);
});

test("bringing up to date moves the worktree from one commit to another", async () => {
	const script = sampleScript();
	await script.make(MAIN, "ui");

	const brought = await script.bringUpToDate(MAIN, "ui");

	assert.notEqual(brought.from, brought.to);
	assert.equal(brought.worktree.head, brought.to);
});

test("a removed worktree is no longer listed", async () => {
	const script = sampleScript();
	await script.make(MAIN, "ui");

	const removing = await script.remove(MAIN, "ui");
	const { worktrees } = await script.list(MAIN);

	assert.deepEqual(removing.removed.name, "ui");
	assert.deepEqual(
		worktrees.map(({ name }) => name),
		[null],
	);
});
