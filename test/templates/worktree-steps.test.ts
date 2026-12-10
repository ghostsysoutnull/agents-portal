import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { isProgramGoneSoon, WorktreeClones } from "./worktree-clones.ts";

function whereIs(program: string): string {
	return execFileSync("sh", ["-c", `command -v ${program}`], {
		encoding: "utf8",
	}).trim();
}

// An installed clone whose worktree ui, made by hand, holds the steps given,
// committed.
async function sceneWithSteps(t: TestContext, steps: string) {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	const ui = await clones.worktree(clone, "ui");
	mkdirSync(join(ui, ".agents-portal"));
	await clones.commitFile(ui, ".agents-portal/worktree-steps.sh", steps);
	await clones.git(ui, "push", "-q", "origin", "ui");
	return { clones, clone, ui };
}

test("the steps run in the worktree's folder, write to the terminal as they run, and ran", async (t) => {
	const { clones, clone, ui } = await sceneWithSteps(t, "pwd\n");

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.match(run.stdout, new RegExp(`^${ui}\nOK: the worktree ui `));
});

test("with --json the steps that ran are answered as ran, and their output is kept out of the answer", async (t) => {
	const { clones, clone } = await sceneWithSteps(t, "echo noise\n");

	const run = await clones.change(clone, ["bring-up-to-date", "ui", "--json"]);

	const answer = JSON.parse(run.stdout);
	assert.deepEqual([answer.steps, "stepsOutput" in answer], ["ran", false]);
});

test("the steps get no input", async (t) => {
	const { clones, clone } = await sceneWithSteps(
		t,
		"if read line; then exit 1; fi\n",
	);

	const run = await clones.script(clone, [
		"bring-up-to-date",
		"ui",
		"--json",
		"--asked",
	]);

	assert.equal(JSON.parse(run.stdout).steps, "ran");
});

test("steps that end with another code failed: the run still ends with 0, and says how they ended", async (t) => {
	const { clones, clone } = await sceneWithSteps(t, "exit 3\n");

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.equal(run.code, 0);
	assert.match(
		run.stdout,
		/^OK: the worktree ui was up to date already, at [0-9a-f]{7}\.\nIts steps failed: they ended with 3\.\n/,
	);
});

test("with --json, steps that failed are answered with the last 20 lines of their output and error output, in the order written", async (t) => {
	const steps =
		"for n in $(seq 1 25); do if [ $((n % 2)) = 0 ]; then echo out $n; else echo err $n >&2; fi; done\nexit 1\n";
	const { clones, clone } = await sceneWithSteps(t, steps);

	const run = await clones.change(clone, ["bring-up-to-date", "ui", "--json"]);

	const answer = JSON.parse(run.stdout);
	const expected = Array.from({ length: 20 }, (_, index) => {
		const n = index + 6;
		return `${n % 2 === 0 ? "out" : "err"} ${n}`;
	}).join("\n");
	assert.deepEqual(
		[run.code, answer.steps, answer.stepsOutput],
		[0, "failed", expected],
	);
});

test("steps stopped at their limit while a program under them runs leave no program running, and failed", async (t) => {
	const { clones, clone } = await sceneWithSteps(
		t,
		'sleep 300 &\necho $! > "$PID_FILE"\nwait\n',
	);
	const pidFile = clones.path("sleep.pid");

	const run = await clones.change(clone, ["bring-up-to-date", "ui"], {
		WORKTREE_STEPS_LIMIT: "1",
		PID_FILE: pidFile,
	});

	assert.equal(run.code, 0, run.stderr);
	assert.match(
		run.stdout,
		/\nIts steps failed: they were stopped after 1 second\.\n/,
	);
	assert.ok(await isProgramGoneSoon(pidFile), "the program under them is gone");
});

test("steps that could not be started failed, and say why", async (t) => {
	const { clones, clone } = await sceneWithSteps(t, "true\n");
	const noBash = clones.repositories.folderOf("no-bash");
	for (const program of ["git", "python3"]) {
		symlinkSync(whereIs(program), join(noBash, program));
	}

	const run = await clones.change(clone, ["bring-up-to-date", "ui"], {
		PATH: noBash,
	});

	assert.equal(run.code, 0, run.stderr);
	assert.match(
		run.stdout,
		/\nIts steps failed: they could not be started: .*bash.*\.\n/,
	);
});

test("with --json, steps that could not be started keep why in stepsOutput", async (t) => {
	const { clones, clone } = await sceneWithSteps(t, "true\n");
	const noBash = clones.repositories.folderOf("no-bash");
	for (const program of ["git", "python3"]) {
		symlinkSync(whereIs(program), join(noBash, program));
	}

	const run = await clones.change(clone, ["bring-up-to-date", "ui", "--json"], {
		PATH: noBash,
	});

	const answer = JSON.parse(run.stdout);
	assert.equal(answer.steps, "failed");
	assert.match(answer.stepsOutput, /No such file or directory: 'bash'/);
});

test("with no steps file there are no steps", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	await clones.worktree(clone, "ui");

	const run = await clones.change(clone, ["bring-up-to-date", "ui", "--json"]);

	assert.equal(JSON.parse(run.stdout).steps, "none");
});
