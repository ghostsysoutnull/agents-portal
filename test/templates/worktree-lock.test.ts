import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { WORKTREE_SCRIPT, WorktreeClones } from "./worktree-clones.ts";

const LOCK_WAIT_MS = 2_000;
const POLL_MS = 50;

// One process that holds the lock alone, as a change does, until it is killed.
const HOLD_LOCK =
	"import fcntl, sys, time\nlock = open(sys.argv[1], 'a')\nfcntl.flock(lock, fcntl.LOCK_EX)\nprint('held', flush=True)\ntime.sleep(30)";

async function holdLock(t: TestContext, clone: string) {
	const ownFolder = join(clone, ".git", "agents-portal-worktrees");
	mkdirSync(ownFolder, { recursive: true });
	const holder = spawn("python3", ["-c", HOLD_LOCK, join(ownFolder, "lock")], {
		stdio: ["ignore", "pipe", "ignore"],
	});
	t.after(() => holder.kill());
	await once(holder.stdout, "data");
	return holder;
}

// How long another change holds the lock while it removes the worktree ui,
// within the 2 seconds a waiting change waits; and how long after the start
// of the waiting run it removes it, once that run has begun to wait.
const OTHER_CHANGE_MS = 1_500;
const WAITING_RUN_STARTED_MS = 300;

// A run in an installed clone with the worktree ui, started while another
// change holds the lock and removes ui and its branch, then lets the lock go.
async function whileAnotherRemovesUi(t: TestContext, args: readonly string[]) {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	await clones.worktree(clone, "ui");
	const holder = await holdLock(t, clone);
	const waiting = clones.change(clone, args);
	await sleep(WAITING_RUN_STARTED_MS);
	await clones.git(clone, "worktree", "remove", `${clone}-ui`);
	await clones.git(clone, "branch", "-D", "ui");
	await sleep(OTHER_CHANGE_MS - WAITING_RUN_STARTED_MS);
	holder.kill();
	return waiting;
}

test("a change that finds the lock held by another waits 2 seconds, then is refused, and changes nothing", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	await holdLock(t, clone);
	const before = await clones.stateOf(clone);
	const startedAt = performance.now();

	const run = await clones.change(clone, ["make", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "Another worktree of this clone is being changed.\n",
	});
	assert.ok(performance.now() - startedAt >= LOCK_WAIT_MS);
	assert.equal(await clones.stateOf(clone), before);
	assert.equal(existsSync(`${clone}-ui`), false);
});

test("a removal that waited on another change judges the clone as that change left it", async (t) => {
	const run = await whileAnotherRemovesUi(t, ["remove", "ui"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "There is no worktree ui.\n",
	});
});

test("a making that waited on another change makes the worktree that change removed", async (t) => {
	const run = await whileAnotherRemovesUi(t, ["make", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.match(run.stdout, /^OK: the worktree ui is made at /);
});

test("a list during a change reads the clone as changing, and one after it does not", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	const go = clones.path("go");
	const started = clones.path("started");
	mkdirSync(join(clone, ".agents-portal"));
	await clones.commitFile(
		clone,
		".agents-portal/worktree-steps.sh",
		`touch '${started}'\nwhile [ ! -e '${go}' ]; do sleep 0.05; done\n`,
	);
	await clones.git(clone, "push", "-q", "origin", "main");
	const making = clones.change(clone, ["make", "ui"]);
	await waitFor(started);

	const during = await clones.list(clone);
	writeFileSync(go, "");
	const made = await making;
	const after = await clones.list(clone);

	assert.equal(made.code, 0, made.stderr);
	assert.deepEqual(
		[during.clone.changing, after.clone.changing],
		[true, false],
	);
});

test("the options come in any order", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();

	const run = await clones.script(clone, [
		"make",
		"ui",
		"--session",
		"3",
		"--asked",
		"--undo-conflict",
		"--json",
	]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(JSON.parse(run.stdout).steps, "none");
});

for (const [why, args] of [
	["an unknown option", ["make", "ui", "--force"]],
	["no name", ["remove"]],
	["an option given twice", ["make", "ui", "--json", "--json"]],
	["a session of 0", ["make", "ui", "--session", "0"]],
	["a session that is no number", ["make", "ui", "--session", "x"]],
	["a session with no number", ["bring-up-to-date", "ui", "--session"]],
	["an option before the name", ["make", "--json", "ui"]],
] as const) {
	test(`${why} gets the usage and the exit code 2, and nothing is changed`, async (t) => {
		const clones = new WorktreeClones(t);
		const clone = await clones.installedClone();

		const run = await clones.script(clone, args);

		assert.equal(run.code, 2);
		assert.match(run.stderr, /^Usage: /);
		assert.equal(
			existsSync(join(clone, ".git", "agents-portal-worktrees")),
			false,
		);
	});
}

test("a change in no git clone is refused before the lock, in JSON with --json", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();

	const run = await clones.repositories.run(folder, [
		"python3",
		WORKTREE_SCRIPT,
		"remove",
		"ui",
		"--json",
	]);

	assert.deepEqual(
		[run.code, JSON.parse(run.stdout)],
		[1, { refusal: `${folder} is in no git clone.` }],
	);
});

test("a change makes the script's own folder in the clone when it is not there", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();

	await clones.change(clone, ["remove", "nothing"]);

	assert.ok(existsSync(join(clone, ".git", "agents-portal-worktrees", "lock")));
});

async function waitFor(file: string): Promise<void> {
	while (!existsSync(file)) {
		await sleep(POLL_MS);
	}
}
