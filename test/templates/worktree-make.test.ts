import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { isProgramGoneSoon, WorktreeClones } from "./worktree-clones.ts";

async function scene(t: TestContext) {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	return { clones, clone, ui: `${clone}-ui` };
}

function makingFile(clone: string, name: string): string {
	return join(clone, ".git", "agents-portal-worktrees", `${name}.making`);
}

// The file a making writes while git makes the worktree, left as a making cut
// short leaves it.
function leaveMakingFile(clone: string, name: string): void {
	mkdirSync(join(clone, ".git", "agents-portal-worktrees"), {
		recursive: true,
	});
	writeFileSync(makingFile(clone, name), "");
}

// A branch ui made by hand, with a commit that changes a file main changes too.
async function branchThatConflicts(
	clones: WorktreeClones,
	clone: string,
	files: readonly string[] = ["same.txt"],
) {
	await clones.git(clone, "switch", "-q", "-c", "ui");
	await clones.commitFiles(clone, files, "from ui");
	const uiCommit = await clones.git(clone, "rev-parse", "HEAD");
	await clones.git(clone, "switch", "-q", "main");
	await clones.commitFiles(clone, files, "from main");
	await clones.git(clone, "push", "-q", "origin", "main");
	return uiCommit;
}

test("make makes the worktree beside the main folder, on a new branch at the main branch that follows it, and says how to start there", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const head = await clones.git(clone, "rev-parse", "HEAD");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.deepEqual(run, {
		code: 0,
		stdout: `OK: the worktree ui is made at ${ui}, on its branch ui at ${head.slice(0, 7)}.\nStart a session there with: cd ${ui} && claude\nThis worktree has no registration of the portal: commit .mcp.json and .claude in the main folder, push them, and bring this worktree up to date.\n`,
		stderr: "",
	});
	assert.equal(
		await clones.git(ui, "rev-parse", "--abbrev-ref", "ui@{upstream}"),
		"origin/main",
	);
});

test("make with --json answers the worktree as list has it, its steps and the warning", async (t) => {
	const { clones, clone, ui } = await scene(t);

	const run = await clones.change(clone, ["make", "ui", "--json"]);

	const answer = JSON.parse(run.stdout);
	assert.equal(run.code, 0);
	assert.deepEqual(answer.worktree, await clones.listed(clone, ui));
	assert.equal(answer.steps, "none");
	assert.match(answer.warning, /^This worktree has no registration/);
	assert.equal("stepsOutput" in answer, false);
});

test("a worktree made with the portal's registration committed has no warning", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.commitFile(clone, ".mcp.json", registrationText());
	await clones.git(clone, "push", "-q", "origin", "main");

	const run = await clones.change(clone, ["make", "ui", "--json"]);

	assert.equal("warning" in JSON.parse(run.stdout), false);
	assert.ok(existsSync(join(ui, ".mcp.json")));
});

test("a main branch of the clone alone is followed too, with . as its remote", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(
		await clones.git(clone, "config", "--get", "branch.ui.remote"),
		".",
	);
});

test("make fetches the main branch's remote first, and starts the branch at what it fetched", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const pushed = await clones.pushToOriginFromElsewhere("new.txt");

	await clones.change(clone, ["make", "ui"]);

	assert.equal(await clones.git(ui, "rev-parse", "HEAD"), pushed);
});

test("a fetch that fails ends the run with git's line, and nothing changed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.git(
		clone,
		"remote",
		"set-url",
		"origin",
		clones.path("gone.git"),
	);
	const before = await clones.stateOf(clone);

	const run = await clones.change(clone, ["make", "ui"]);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, /^git fetch failed: fatal: /);
	assert.equal(await clones.stateOf(clone), before);
	assert.equal(existsSync(ui), false);
});

test("a fetch not done within its limit is stopped with every program under it, and ends the run", async (t) => {
	const { clones, clone } = await scene(t);
	const pidFile = clones.path("ssh.pid");
	const slowSsh = clones.path("slow-ssh");
	writeFileSync(slowSsh, `#!/bin/sh\necho $$ > '${pidFile}'\nexec sleep 30\n`);
	chmodSync(slowSsh, 0o755);
	await clones.git(
		clone,
		"remote",
		"set-url",
		"origin",
		"ssh://example.invalid/x.git",
	);

	const run = await clones.change(clone, ["make", "ui"], {
		GIT_SSH_COMMAND: slowSsh,
		WORKTREE_FETCH_LIMIT: "1",
	});

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"The fetch of origin was not done after 1 second, and was stopped.\n",
	});
	assert.ok(await isProgramGoneSoon(pidFile), "its ssh is stopped too");
});

test("a branch of that name that no worktree is on is taken over, and brought up to date", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.git(clone, "branch", "ui");
	await clones.git(clone, "switch", "-q", "ui");
	await clones.commitFile(clone, "ui.txt", "from ui");
	await clones.git(clone, "switch", "-q", "main");
	const pushed = await clones.pushToOriginFromElsewhere("main.txt");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(await clones.git(ui, "branch", "--show-current"), "ui");
	assert.equal(await clones.git(ui, "rev-parse", "HEAD~1"), pushed);
	assert.ok(existsSync(join(ui, "ui.txt")));
});

test("a conflict on a branch taken over, with --undo-conflict, is refused with its files, and leaves nothing", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const uiCommit = await branchThatConflicts(clones, clone);
	const before = await clones.stateOf(clone);

	const run = await clones.change(clone, ["make", "ui", "--undo-conflict"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"The branch ui does not fit on origin/main, in same.txt. Make it at the terminal to settle the conflict there.\n",
	});
	assert.equal(await clones.stateOf(clone), before);
	assert.equal(await clones.git(clone, "rev-parse", "ui"), uiCommit);
	assert.equal(existsSync(ui), false);
});

test("a conflict on a branch taken over, from the terminal, leaves the worktree made and stopped at the conflict", async (t) => {
	const { clones, clone, ui } = await scene(t);
	const uiCommit = await branchThatConflicts(clones, clone);

	const run = await clones.change(clone, ["make", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: `OK: the worktree ui is made at ${ui}, on its branch ui at ${uiCommit.slice(0, 7)}.\nStart a session there with: cd ${ui} && claude\n`,
		stderr:
			"The branch ui does not fit on origin/main, in same.txt. Settle it there with git rebase --continue, or undo it with git rebase --abort.\nThen bring it up to date: that copies the approval of the portal and runs the steps.\n",
	});
	const listed = await clones.listed(clone, ui);
	assert.match(listed.upToDateRefusal, /^A rebase is under way there/);
});

test("a conflict with --json and no --undo-conflict is written as a refusal with the line of a conflict stopped there", async (t) => {
	const { clones, clone } = await scene(t);
	await branchThatConflicts(clones, clone);

	const run = await clones.change(clone, ["make", "ui", "--json"]);

	assert.deepEqual(
		[run.code, JSON.parse(run.stdout)],
		[
			1,
			{
				refusal:
					"The branch ui does not fit on origin/main, in same.txt. Settle it there with git rebase --continue, or undo it with git rebase --abort.",
			},
		],
	);
});

test("10 files in conflict are named all, and 11 name the first 10 and 1 more", async (t) => {
	const files = Array.from({ length: 11 }, (_, index) => `f${index + 10}.txt`);
	const ten = files.slice(0, 10).join(", ");
	for (const [count, written] of [
		[10, ten],
		[11, `${ten} and 1 more`],
	] as const) {
		const { clones, clone } = await scene(t);
		await branchThatConflicts(clones, clone, files.slice(0, count));

		const run = await clones.change(clone, ["make", "ui", "--undo-conflict"]);

		assert.equal(
			run.stderr,
			`The branch ui does not fit on origin/main, in ${written}. Make it at the terminal to settle the conflict there.\n`,
		);
	}
});

test("NAME.making with git's worktree locked initializing is a making cut short: refused, and nothing changed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.worktree(clone, "ui");
	await clones.git(clone, "worktree", "lock", "--reason", "initializing", ui);
	leaveMakingFile(clone, "ui");
	const before = await clones.stateOf(clone);

	const run = await clones.change(clone, ["make", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: `A making of ui was cut short: look at ${ui}, then remove it with git worktree remove -f -f ${ui} before you make it again.\n`,
	});
	assert.equal(await clones.stateOf(clone), before);
	assert.ok(existsSync(makingFile(clone, "ui")));
});

test("NAME.making with no worktree and no folder of that name is deleted, and the worktree is made", async (t) => {
	const { clones, clone, ui } = await scene(t);
	leaveMakingFile(clone, "ui");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.ok(existsSync(ui));
	assert.equal(existsSync(makingFile(clone, "ui")), false);
});

test("NAME.making beside a worktree made by hand is deleted, and the folder there refuses the making", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.worktree(clone, "ui");
	leaveMakingFile(clone, "ui");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.equal(run.stderr, `${ui} is there already.\n`);
	assert.equal(existsSync(makingFile(clone, "ui")), false);
});

for (const [rule, arrange, line] of [
	[
		"no main branch named",
		(clones: WorktreeClones, clone: string) =>
			clones.git(clone, "config", "--unset", "agents-portal.mainBranch"),
		() => "No main branch is named: run install.",
	],
	[
		"a main branch that is not there",
		(clones: WorktreeClones, clone: string) =>
			clones.nameMainBranch(clone, "origin/gone"),
		() =>
			"The main branch origin/gone is not there: run install again with --main-branch.",
	],
	[
		"a worktree of that name whose folder is gone",
		async (clones: WorktreeClones, clone: string) => {
			const ui = await clones.worktree(clone, "ui");
			await clones.git(ui, "rev-parse");
			await clones.repositories.run(clone, ["rm", "-rf", ui]);
		},
		() => "The worktree ui is there, with its folder gone: remove it first.",
	],
	[
		"a folder of that name",
		async (_clones: WorktreeClones, clone: string) => {
			mkdirSync(`${clone}-ui`);
		},
		(clone: string) => `${clone}-ui is there already.`,
	],
	[
		"a branch of that name in use by another worktree",
		async (clones: WorktreeClones, clone: string) => {
			await clones.git(
				clone,
				"worktree",
				"add",
				"-q",
				"-b",
				"ui",
				clones.path("elsewhere"),
			);
		},
		(_clone: string, clones: WorktreeClones) =>
			`The branch ui is in use by the worktree at ${clones.path("elsewhere")}.`,
	],
] as const) {
	test(`make refuses ${rule}, and changes nothing`, async (t) => {
		const { clones, clone } = await scene(t);
		await arrange(clones, clone);
		const before = await clones.stateOf(clone);

		const run = await clones.change(clone, ["make", "ui"]);

		assert.deepEqual(run, {
			code: 1,
			stdout: "",
			stderr: `${line(clone, clones)}\n`,
		});
		assert.equal(await clones.stateOf(clone), before);
	});
}

for (const text of ["UI", "9lives", "main", "a".repeat(41), "../ui"]) {
	test(`make refuses the text ${text.slice(0, 12)} as no name`, async (t) => {
		const { clones, clone } = await scene(t);

		const run = await clones.change(clone, ["make", text, "--json"]);

		assert.deepEqual(
			[run.code, JSON.parse(run.stdout)],
			[
				1,
				{
					refusal:
						"A name is lower-case letters, digits and dashes, and not the main branch's.",
				},
			],
		);
	});
}

test("make run from another worktree makes the worktree beside the main folder", async (t) => {
	const { clones, clone } = await scene(t);
	const other = await clones.worktree(clone, "other");

	const run = await clones.change(other, ["make", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.ok(existsSync(`${clone}-ui`));
});

test("a folder with a space is quoted in the start command as the shell needs it", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote("my work");
	await clones.nameMainBranch(clone, "main");

	const run = await clones.change(clone, ["make", "ui"]);

	assert.match(
		run.stdout,
		new RegExp(`\nStart a session there with: cd '${clone}-ui' && claude\n`),
	);
});

function registrationText(): string {
	return JSON.stringify({
		mcpServers: {
			"agents-portal": { type: "http", url: "http://127.0.0.1:9/mcp/AP" },
		},
	});
}
