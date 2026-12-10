import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { type Extra, Repositories, type Run } from "./repositories.ts";

const REAL_GIT = execFileSync("sh", ["-c", "command -v git"], {
	encoding: "utf8",
}).trim();

export const WORKTREE_SCRIPT = resolve(
	import.meta.dirname,
	"../../templates/worktree-script.py",
);

// A worktree as list answers it, read loosely as a test reads it.
// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it asked for.
export type ListedWorktree = any;

// What list answers with --json.
export type Listing = {
	// biome-ignore lint/suspicious/noExplicitAny: as ListedWorktree.
	readonly clone: any;
	readonly worktrees: readonly ListedWorktree[];
};

// The scratch repositories of a test, removed after it, with the worktree
// script to run in them. Folders are named by their real path, as git names
// them.
export class WorktreeClones {
	readonly repositories: Repositories;

	constructor(t: TestContext) {
		this.repositories = new Repositories();
		t.after(() => this.repositories.remove());
	}

	path(...names: string[]): string {
		return join(realpathSync(this.repositories.folder), ...names);
	}

	git(cwd: string, ...args: string[]): Promise<string> {
		return this.repositories.git(cwd, ...args);
	}

	// A clone with no remote and one commit, on main.
	async cloneWithNoRemote(name = "work"): Promise<string> {
		const clone = this.path(name);
		await this.git(this.path(), "init", "-q", "-b", "main", clone);
		await this.repositories.commit(clone, "AP-1: the first");
		return clone;
	}

	// A clone of a bare remote, with one commit pushed to origin's main.
	async cloneOfOrigin(name = "work"): Promise<string> {
		await this.repositories.remote();
		const clone = this.path(name);
		await this.git(this.path(), "clone", "-q", this.path("remote.git"), clone);
		await this.repositories.commit(clone, "AP-1: the first");
		await this.git(clone, "push", "-q", "origin", "main");
		return clone;
	}

	// A worktree beside the main folder, on a new branch of the name.
	async worktree(clone: string, name: string): Promise<string> {
		const folder = `${clone}-${name}`;
		await this.git(clone, "worktree", "add", "-q", "-b", name, folder);
		return folder;
	}

	// A clone with no remote and its worktree ui, whose rebase on main stopped
	// at a conflict.
	async worktreeInRebase(): Promise<{ clone: string; ui: string }> {
		const clone = await this.cloneWithNoRemote();
		const ui = await this.worktree(clone, "ui");
		await this.commitFile(ui, "same.txt", "from ui");
		await this.commitFile(clone, "same.txt", "from main");
		const rebase = await this.repositories.run(ui, ["git", "rebase", "main"]);
		assert.equal(rebase.code, 1, "the rebase stops at the conflict");
		return { clone, ui };
	}

	// A clone of origin as install leaves it: origin/main is its main branch.
	async installedClone(): Promise<string> {
		const clone = await this.cloneOfOrigin();
		await this.nameMainBranch(clone, "origin/main");
		return clone;
	}

	// A commit pushed to origin's main from a second clone, which the first
	// has not fetched.
	async pushToOriginFromElsewhere(file: string): Promise<string> {
		const elsewhere = this.path("elsewhere");
		await this.git(
			this.path(),
			"clone",
			"-q",
			this.path("remote.git"),
			elsewhere,
		);
		await this.commitFile(elsewhere, file, `from elsewhere: ${file}`);
		await this.git(elsewhere, "push", "-q", "origin", "main");
		return this.git(elsewhere, "rev-parse", "HEAD");
	}

	// What git holds of the clone's worktrees and branches, to compare before
	// and after a run that must change nothing.
	async stateOf(clone: string): Promise<string> {
		const worktrees = await this.git(clone, "worktree", "list", "--porcelain");
		const branches = await this.git(
			clone,
			"for-each-ref",
			"--format=%(refname) %(objectname)",
			"refs/heads/",
		);
		return `${worktrees}\n${branches}`;
	}

	async nameMainBranch(clone: string, branch: string): Promise<void> {
		await this.git(clone, "config", "agents-portal.mainBranch", branch);
	}

	// A commit with a file of its own, so that commits can conflict.
	async commitFile(cwd: string, file: string, text: string): Promise<void> {
		await this.commitFiles(cwd, [file], text);
	}

	// One commit that writes each file with the text.
	async commitFiles(
		cwd: string,
		files: readonly string[],
		text: string,
	): Promise<void> {
		for (const file of files) {
			writeFileSync(join(cwd, file), text);
		}
		await this.git(cwd, "add", ...files);
		await this.git(cwd, "commit", "-q", "-m", `AP-1: ${files.join(", ")}`);
	}

	script(
		cwd: string,
		args: readonly string[],
		extra: Extra = {},
	): Promise<Run> {
		return this.repositories.run(
			cwd,
			["python3", WORKTREE_SCRIPT, ...args],
			extra,
		);
	}

	// A run of make, bring-up-to-date or remove that leaves the portal out, as
	// the portal's own runs do.
	change(
		cwd: string,
		args: readonly string[],
		extra: Extra = {},
	): Promise<Run> {
		return this.script(cwd, [...args, "--asked"], extra);
	}

	// What a run is given so that git fails, as git fails for a cause of its
	// own, whenever its arguments hold the text, and is the real git otherwise.
	gitThatFailsOn(failingOn: string): Extra {
		const folder = this.repositories.folderOf("stand-in-git");
		const standIn = join(folder, "git");
		writeFileSync(
			standIn,
			`#!/bin/sh\ncase "$*" in\n*"${failingOn}"*)\n\techo "fatal: git cannot do it now" >&2\n\texit 128\n\t;;\nesac\nexec "${REAL_GIT}" "$@"\n`,
		);
		chmodSync(standIn, 0o755);
		return { PATH: `${folder}:${process.env.PATH}` };
	}

	// What list answers with --json, which must succeed.
	async list(cwd: string): Promise<Listing> {
		const run = await this.script(cwd, ["list", "--json"]);
		assert.equal(run.code, 0, run.stderr);
		return JSON.parse(run.stdout);
	}

	// The worktree of that folder, as list answers it.
	async listed(clone: string, folder: string): Promise<ListedWorktree> {
		const { worktrees } = await this.list(clone);
		const found = worktrees.find((worktree) => worktree.folder === folder);
		assert.ok(found, `list names ${folder}`);
		return found;
	}
}

const POLL_MS = 20;
const LONGEST_WAIT_MS = 5_000;

// Whether the program whose number the file holds is gone within a few
// seconds, as one stopped at its limit is.
export async function isProgramGoneSoon(pidFile: string): Promise<boolean> {
	const pid = Number(readFileSync(pidFile, "utf8"));
	const deadline = performance.now() + LONGEST_WAIT_MS;
	while (isRunning(pid)) {
		if (performance.now() > deadline) {
			return false;
		}
		await sleep(POLL_MS);
	}
	return true;
}

function isRunning(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}
