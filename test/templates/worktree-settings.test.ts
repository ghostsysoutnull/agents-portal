import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { WorktreeClones } from "./worktree-clones.ts";

const SETTINGS = join(".claude", "settings.local.json");
const SETTINGS_TEXT = '{"enabledMcpjsonServers": ["agents-portal"]}\n';

// An installed clone whose main folder holds the settings file, which git
// does not ignore, and its worktree ui made by hand without it.
async function scene(t: TestContext) {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	mkdirSync(join(clone, ".claude"));
	writeFileSync(join(clone, SETTINGS), SETTINGS_TEXT);
	const ui = await clones.worktree(clone, "ui");
	return { clones, clone, ui };
}

async function markOf(clones: WorktreeClones, folder: string) {
	const gitFolder = await clones.git(folder, "rev-parse", "--absolute-git-dir");
	return join(gitFolder, "agents-portal-settings-copied");
}

test("bringing up to date copies the settings file from the main folder, with its mark", async (t) => {
	const { clones, clone, ui } = await scene(t);

	const run = await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(readFileSync(join(ui, SETTINGS), "utf8"), SETTINGS_TEXT);
	assert.equal(
		readFileSync(await markOf(clones, ui), "utf8"),
		createHash("sha256").update(SETTINGS_TEXT).digest("hex"),
	);
});

test("make copies it too", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.installedClone();
	mkdirSync(join(clone, ".claude"));
	writeFileSync(join(clone, SETTINGS), SETTINGS_TEXT);

	await clones.change(clone, ["make", "ui"]);

	assert.equal(
		readFileSync(join(`${clone}-ui`, SETTINGS), "utf8"),
		SETTINGS_TEXT,
	);
});

test("list counts a settings file the script copied as ignored, not as a file not committed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);

	const listed = await clones.listed(clone, ui);

	assert.deepEqual(
		[
			listed.notCommitted,
			listed.ignored,
			listed.ignoredCount,
			listed.removeRefusal,
		],
		[0, [".claude/settings.local.json"], 1, null],
	);
});

test("a settings file whose SHA-256 differs from the mark is the human's own, and counts as a file not committed", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);
	writeFileSync(join(ui, SETTINGS), '{"changed": true}\n');

	const listed = await clones.listed(clone, ui);

	assert.deepEqual([listed.notCommitted, listed.ignored], [1, []]);
});

test("a worktree made anew under the same folder has no mark, so its settings file counts as any file", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);
	await clones.change(clone, ["remove", "ui"]);
	await clones.worktree(clone, "ui");
	mkdirSync(join(ui, ".claude"));
	writeFileSync(join(ui, SETTINGS), SETTINGS_TEXT);

	const listed = await clones.listed(clone, ui);

	assert.equal(existsSync(await markOf(clones, ui)), false);
	assert.equal(listed.notCommitted, 1);
});

test("a settings file the worktree has already is not copied over", async (t) => {
	const { clones, clone, ui } = await scene(t);
	mkdirSync(join(ui, ".claude"));
	writeFileSync(join(ui, SETTINGS), "the human's own\n");
	await clones.git(ui, "add", SETTINGS);
	await clones.git(ui, "commit", "-q", "-m", "AP-1: settings");

	await clones.change(clone, ["bring-up-to-date", "ui"]);

	assert.equal(readFileSync(join(ui, SETTINGS), "utf8"), "the human's own\n");
});

test("removing deletes the settings file the script copied, and removes the worktree", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(existsSync(ui), false);
});

test("when git keeps the worktree, the settings file is copied back", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);

	const run = await clones.change(
		clone,
		["remove", "ui"],
		clones.gitThatFailsOn("worktree remove"),
	);

	assert.equal(run.code, 1);
	assert.equal(readFileSync(join(ui, SETTINGS), "utf8"), SETTINGS_TEXT);
	assert.equal((await clones.listed(clone, ui)).notCommitted, 0);
});

test("when git keeps the worktree and the main folder no longer has the settings file, nothing is copied, and the run fails", async (t) => {
	const { clones, clone, ui } = await scene(t);
	await clones.change(clone, ["bring-up-to-date", "ui"]);
	rmSync(join(clone, SETTINGS));

	const run = await clones.change(
		clone,
		["remove", "ui"],
		clones.gitThatFailsOn("worktree remove"),
	);

	assert.deepEqual(
		[run.code, run.stdout, run.stderr],
		[1, "", "git worktree failed: fatal: git cannot do it now\n"],
	);
	assert.ok(existsSync(ui));
	assert.equal(existsSync(join(ui, SETTINGS)), false);
});

test("a settings file git ignores is left in place, and goes with the folder", async (t) => {
	const { clones, clone, ui } = await scene(t);
	writeFileSync(join(clone, ".git", "info", "exclude"), ".claude/\n");
	await clones.change(clone, ["bring-up-to-date", "ui"]);

	const run = await clones.change(clone, ["remove", "ui"]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(existsSync(ui), false);
});
