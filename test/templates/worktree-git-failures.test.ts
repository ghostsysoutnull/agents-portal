import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { writeRegistration } from "./repositories.ts";
import { WORKTREE_SCRIPT, WorktreeClones } from "./worktree-clones.ts";

const NO_PORTAL_URL = "http://127.0.0.1:9/mcp/AP";

const DUBIOUS = /^git rev-parse failed: fatal: detected dubious ownership/;

const REAL_GIT = execFileSync("sh", ["-c", "command -v git"], {
	encoding: "utf8",
}).trim();

const PYTHON = execFileSync("sh", ["-c", "command -v python3"], {
	encoding: "utf8",
}).trim();

// A git that fails as git fails on a folder of another owner whenever its
// arguments hold the text given, and is the real git otherwise.
function gitThatFailsOn(clones: WorktreeClones, failingOn: string) {
	const folder = clones.repositories.folderOf("stand-in-git");
	const standIn = join(folder, "git");
	writeFileSync(
		standIn,
		`#!/bin/sh
case "$*" in
*"${failingOn}"*)
	echo "fatal: detected dubious ownership in repository at '$PWD'" >&2
	exit 128
	;;
esac
exec "${REAL_GIT}" "$@"
`,
	);
	chmodSync(standIn, 0o755);
	return { PATH: `${folder}:${process.env.PATH}` };
}

async function scene(t: TestContext) {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	return { clones, clone };
}

test("with git missing, list fails, and does not say the folder is in no git clone", async (t) => {
	const { clones, clone } = await scene(t);

	const run = await clones.repositories.run(
		clone,
		[PYTHON, WORKTREE_SCRIPT, "list", "--json"],
		{ PATH: "/nonexistent" },
	);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, /^git could not be run: /);
});

test("git refusing the folder makes list fail, and not say the folder is in no git clone", async (t) => {
	const { clones, clone } = await scene(t);

	const run = await clones.script(
		clone,
		["list", "--json"],
		gitThatFailsOn(clones, "rev-parse --git-dir"),
	);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, DUBIOUS);
});

test("git failing to read the main branch makes list fail, and not say the branch is not there", async (t) => {
	const { clones, clone } = await scene(t);
	await clones.nameMainBranch(clone, "main");

	const run = await clones.script(
		clone,
		["list", "--json"],
		gitThatFailsOn(clones, "rev-parse --verify"),
	);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, DUBIOUS);
});

test("git failing to read the config makes list fail, and not say no main branch is named", async (t) => {
	const { clones, clone } = await scene(t);

	const run = await clones.script(
		clone,
		["list", "--json"],
		gitThatFailsOn(clones, "config --get"),
	);

	assert.deepEqual([run.code, run.stdout], [1, ""]);
	assert.match(run.stderr, /^git config failed: fatal: detected dubious/);
});

test("git refusing the folder refuses install with git's failure, not as a folder in no git clone", async (t) => {
	const { clones, clone } = await scene(t);
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await clones.script(
		clone,
		["install"],
		gitThatFailsOn(clones, "rev-parse --git-dir"),
	);

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/^Refused: git rev-parse failed: fatal: detected dubious/,
	);
});

test("git failing to read the branch --main-branch names refuses install with git's failure, not as a branch not there", async (t) => {
	const { clones, clone } = await scene(t);
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await clones.script(
		clone,
		["install", "--main-branch", "main"],
		gitThatFailsOn(clones, "rev-parse --verify"),
	);

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/^Refused: git rev-parse failed: fatal: detected dubious/,
	);
});

test("install refuses a folder in no git clone only when git says so", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();
	writeRegistration(folder, NO_PORTAL_URL);

	const run = await clones.script(folder, ["install"]);

	assert.equal(run.stderr, `Refused: ${folder} is in no git clone.\n`);
});
