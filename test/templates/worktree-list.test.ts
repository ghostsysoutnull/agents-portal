import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
	existsSync,
	mkdirSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { WorktreeClones } from "./worktree-clones.ts";

test("list answers a clone with no remote: its folder, no main branch, no last fetch, and not changing", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();

	const { clone: answered } = await clones.list(clone);

	assert.deepEqual(answered, {
		folder: clone,
		mainBranch: null,
		lastFetch: null,
		changing: false,
	});
});

test("list answers each field of the main folder of a clone with no remote, where every commit is not pushed", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");
	const head = await clones.git(clone, "rev-parse", "HEAD");

	const { worktrees } = await clones.list(clone);

	assert.deepEqual(worktrees, [
		{
			folder: clone,
			name: null,
			main: true,
			gone: false,
			branch: "main",
			head: head.slice(0, 7),
			behind: 0,
			notPushed: 1,
			notCommitted: 0,
			ignored: [],
			ignoredCount: 0,
			upToDateRefusal: "The main folder is not changed.",
			removeRefusal: "The main folder is not changed.",
		},
	]);
});

test("list answers each field of a worktree of a clone with origin", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/main");
	const ui = await clones.worktree(clone, "ui");
	await clones.repositories.commit(ui, "AP-2: not pushed");
	const head = await clones.git(ui, "rev-parse", "HEAD");

	const listed = await clones.listed(clone, ui);

	assert.deepEqual(listed, {
		folder: ui,
		name: "ui",
		main: false,
		gone: false,
		branch: "ui",
		head: head.slice(0, 7),
		behind: 0,
		notPushed: 1,
		notCommitted: 0,
		ignored: [],
		ignoredCount: 0,
		upToDateRefusal: null,
		removeRefusal: "1 commit of ui is not pushed.",
	});
});

test("list answers the clone of origin with its main branch", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/main");

	const { clone: answered } = await clones.list(clone);

	assert.equal(answered.mainBranch, "origin/main");
	assert.equal(answered.folder, clone);
});

test("behind counts the commits of the main branch the worktree lacks, as the clone has it now", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/main");
	const ui = await clones.worktree(clone, "ui");
	await clones.repositories.commit(clone, "AP-2: one");
	await clones.repositories.commit(clone, "AP-2: two");
	await clones.git(clone, "push", "-q", "origin", "main");

	const listed = await clones.listed(clone, ui);

	assert.equal(listed.behind, 2);
});

test("behind is none when no main branch is named, and when the one named is not there", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	const ui = await clones.worktree(clone, "ui");

	const unnamed = await clones.listed(clone, ui);
	await clones.nameMainBranch(clone, "origin/gone");
	const notThere = await clones.listed(clone, ui);

	assert.equal(unnamed.behind, null);
	assert.equal(notThere.behind, null);
});

test("the main folder comes first, then the others by folder", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const zeta = await clones.worktree(clone, "zeta");
	const alpha = await clones.worktree(clone, "alpha");

	const { worktrees } = await clones.list(clone);

	assert.deepEqual(
		worktrees.map(({ folder }) => folder),
		[clone, alpha, zeta],
	);
});

test("list from a worktree answers the same clone", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	mkdirSync(join(ui, "deep"));

	const fromClone = await clones.list(clone);
	const fromWorktree = await clones.list(join(ui, "deep"));

	assert.deepEqual(fromWorktree, fromClone);
});

test("a worktree whose folder is gone is listed as gone, with nothing read from its folder", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	const head = await clones.git(ui, "rev-parse", "HEAD");
	rmSync(ui, { recursive: true });

	const listed = await clones.listed(clone, ui);

	assert.deepEqual(
		{
			gone: listed.gone,
			name: listed.name,
			branch: listed.branch,
			head: listed.head,
			notPushed: listed.notPushed,
			notCommitted: listed.notCommitted,
			ignored: listed.ignored,
			ignoredCount: listed.ignoredCount,
		},
		{
			gone: true,
			name: "ui",
			branch: "ui",
			head: head.slice(0, 7),
			notPushed: 1,
			notCommitted: null,
			ignored: null,
			ignoredCount: null,
		},
	);
});

test("a worktree whose folder fits no name is listed with none", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const elsewhere = clones.path("elsewhere");
	await clones.git(clone, "worktree", "add", "-q", "-b", "side", elsewhere);
	const upperCase = `${clone}-UI`;
	await clones.git(clone, "worktree", "add", "-q", "-b", "upper", upperCase);

	const { worktrees } = await clones.list(clone);

	assert.deepEqual(
		worktrees.map(({ name }) => name),
		[null, null, null],
	);
});

test("a name is 1 to 40 lower-case letters, digits and dashes, starting with a letter", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const forty = `a${"b".repeat(38)}9`;
	const fortyOne = `${forty}c`;
	for (const name of ["x", forty, fortyOne, "9lives", "with-dash"]) {
		await clones.git(
			clone,
			"worktree",
			"add",
			"-q",
			"--detach",
			`${clone}-${name}`,
		);
	}

	const { worktrees } = await clones.list(clone);

	const names = new Map(
		worktrees.map(({ folder, name }) => [folder.slice(clone.length + 1), name]),
	);
	assert.deepEqual(
		[forty, fortyOne, "9lives", "x", "with-dash"].map((name) =>
			names.get(name),
		),
		[forty, null, null, "x", "with-dash"],
	);
});

test("a worktree that git marks prunable while its folder is there is listed as gone", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	rmSync(join(ui, ".git"));

	const listed = await clones.listed(clone, ui);

	assert.deepEqual(
		[listed.gone, listed.branch, listed.notCommitted, listed.upToDateRefusal],
		[true, "ui", null, "No main branch is named: run install."],
	);
});

test("a folder with a line break in its name is read as it is", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const broken = clones.path("two\nlines");
	await clones.git(clone, "worktree", "add", "-q", "-b", "side", broken);

	const { worktrees } = await clones.list(clone);

	assert.deepEqual(
		worktrees.map(({ folder, gone }) => [folder, gone]),
		[
			[clone, false],
			[broken, false],
		],
	);
});

test("a worktree has its name whatever branch it is on", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = `${clone}-ui`;
	await clones.git(clone, "worktree", "add", "-q", "-b", "other", ui);

	const listed = await clones.listed(clone, ui);

	assert.deepEqual([listed.name, listed.branch], ["ui", "other"]);
});

test("a detached worktree is listed with no branch", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const detached = `${clone}-detached`;
	await clones.git(clone, "worktree", "add", "-q", "--detach", detached);

	const listed = await clones.listed(clone, detached);

	assert.deepEqual([listed.name, listed.branch], ["detached", null]);
});

test("a worktree in a rebase is listed with no branch", async (t) => {
	const clones = new WorktreeClones(t);
	const { clone, ui } = await clones.worktreeInRebase();

	const listed = await clones.listed(clone, ui);

	assert.equal(listed.branch, null);
});

test("ignored node_modules counts 0 not committed, and is named among the ignored", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.commitFile(clone, ".gitignore", "node_modules/\n");
	mkdirSync(join(clone, "node_modules", "a-package"), { recursive: true });
	writeFileSync(join(clone, "node_modules", "a-package", "index.js"), "");

	const [main] = (await clones.list(clone)).worktrees;

	assert.deepEqual(
		[main.notCommitted, main.ignored, main.ignoredCount],
		[0, ["node_modules/"], 1],
	);
});

test("ignored names the first 10 entries git ignores, and counts them all", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.commitFile(clone, ".gitignore", "*.log\n");
	for (let number = 10; number < 22; number += 1) {
		writeFileSync(join(clone, `${number}.log`), "");
	}

	const [main] = (await clones.list(clone)).worktrees;

	assert.equal(main.ignoredCount, 12);
	assert.deepEqual(
		main.ignored,
		Array.from({ length: 10 }, (_, index) => `${index + 10}.log`),
	);
});

test("notCommitted counts each new file of a new folder, and each changed file", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.commitFile(clone, "kept.txt", "one");
	mkdirSync(join(clone, "new"));
	for (const name of ["a", "b", "c"]) {
		writeFileSync(join(clone, "new", name), "");
	}
	writeFileSync(join(clone, "kept.txt"), "two");

	const [main] = (await clones.list(clone)).worktrees;

	assert.equal(main.notCommitted, 4);
});

test("a file moved counts once, though git writes the path it came from", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.commitFile(clone, "before.txt", "text");
	await clones.git(clone, "mv", "before.txt", "after.txt");

	const [main] = (await clones.list(clone)).worktrees;

	assert.equal(main.notCommitted, 1);
});

test("paths with a space are answered as they are", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote("my work");
	const ui = await clones.worktree(clone, "ui");
	writeFileSync(join(ui, "a new file.txt"), "");
	await clones.commitFile(clone, ".gitignore", "ignored file.txt\n");
	writeFileSync(join(clone, "ignored file.txt"), "");

	const { clone: answered, worktrees } = await clones.list(clone);

	assert.equal(answered.folder, clone);
	assert.deepEqual(
		worktrees.map(({ folder, name, notCommitted, ignored }) => [
			folder,
			name,
			notCommitted,
			ignored,
		]),
		[
			[clone, null, 0, ["ignored file.txt"]],
			[ui, "ui", 1, []],
		],
	);
});

test("lastFetch is the newest change of a FETCH_HEAD, of the clone's or of a worktree's, to the second in UTC", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.worktree(clone, "ui");
	const older = join(clone, ".git", "FETCH_HEAD");
	const newer = join(clone, ".git", "worktrees", "work-ui", "FETCH_HEAD");
	writeFileSync(older, "");
	writeFileSync(newer, "");
	utimesSync(older, new Date(1_000), new Date("2026-12-08T10:00:00.900Z"));
	utimesSync(newer, new Date(1_000), new Date("2026-12-08T20:31:07.900Z"));

	const { clone: answered } = await clones.list(clone);

	assert.equal(answered.lastFetch, "2026-12-08T20:31:07Z");
});

test("lastFetch follows a real fetch", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	const before = Math.floor(Date.now() / 1000) * 1000;

	await clones.git(clone, "fetch", "-q", "origin");
	const { clone: answered } = await clones.list(clone);

	assert.ok(Date.parse(answered.lastFetch) >= before);
});

test("changing is true while the lock is held, and false when it is not or there is no lock file", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ownFolder = join(clone, ".git", "agents-portal-worktrees");

	const withNoFile = await clones.list(clone);
	mkdirSync(ownFolder);
	writeFileSync(join(ownFolder, "lock"), "");
	const notHeld = await clones.list(clone);
	await holdLock(t, join(ownFolder, "lock"));
	const held = await clones.list(clone);

	assert.deepEqual(
		[withNoFile, notHeld, held].map((listing) => listing.clone.changing),
		[false, false, true],
	);
});

test("changing is false while another list holds the lock for a moment", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ownFolder = join(clone, ".git", "agents-portal-worktrees");
	mkdirSync(ownFolder);
	writeFileSync(join(ownFolder, "lock"), "");

	await holdLock(t, join(ownFolder, "lock"), "LOCK_SH");
	const listing = await clones.list(clone);

	assert.equal(listing.clone.changing, false);
});

test("list changes nothing: it makes no folder of its own in the clone", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();

	await clones.list(clone);

	assert.equal(
		existsSync(join(clone, ".git", "agents-portal-worktrees")),
		false,
	);
});

test("list refuses a folder in no git clone, with its line in JSON and the exit code 1", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();

	const run = await clones.script(folder, ["list", "--json"]);

	assert.equal(run.code, 1);
	assert.deepEqual(JSON.parse(run.stdout), {
		refusal: `${folder} is in no git clone.`,
	});
});

test("list refuses a bare clone, also from a worktree of it", async (t) => {
	const clones = new WorktreeClones(t);
	const bare = clones.path("bare.git");
	await clones.git(clones.path(), "init", "-q", "--bare", "-b", "main", bare);
	const seed = await clones.cloneWithNoRemote("seed");
	await clones.git(seed, "push", "-q", bare, "main");
	const worktree = clones.path("bare-ui");
	await clones.git(bare, "worktree", "add", "-q", "-b", "ui", worktree);

	const inBare = await clones.script(bare, ["list", "--json"]);
	const inWorktree = await clones.script(worktree, ["list", "--json"]);

	for (const run of [inBare, inWorktree]) {
		assert.equal(run.code, 1);
		assert.deepEqual(JSON.parse(run.stdout), {
			refusal: "A bare clone has no main folder.",
		});
	}
});

test("without --json, list writes lines for a human that name each folder and its refusals", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");

	const run = await clones.script(clone, ["list"]);

	assert.equal(run.code, 0);
	assert.match(run.stdout, new RegExp(`The clone at ${clone}\n`));
	assert.match(run.stdout, new RegExp(`${ui}: the worktree ui, on ui at `));
	assert.match(
		run.stdout,
		/bring up to date: No main branch is named: run install\./,
	);
});

test("without --json, a refusal goes to the error output", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();

	const run = await clones.script(folder, ["list"]);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: `${folder} is in no git clone.\n`,
	});
});

test("an unknown command or option is answered with the usage and the exit code 2", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();

	const runs = await Promise.all([
		clones.script(clone, ["make", "ui"]),
		clones.script(clone, ["list", "--yaml"]),
		clones.script(clone, []),
	]);

	for (const run of runs) {
		assert.equal(run.code, 2);
		assert.match(run.stderr, /^Usage: /);
	}
});

// One process that holds the lock until it is killed: the lock goes with it.
const HOLD_LOCK =
	"import fcntl, sys, time\nlock = open(sys.argv[1])\nfcntl.flock(lock, getattr(fcntl, sys.argv[2]))\nprint('held', flush=True)\ntime.sleep(30)";

// Holds the lock as a change does, LOCK_EX, or as another list does, LOCK_SH.
// It is let go when the test ends, whether the test passes or not.
async function holdLock(
	t: TestContext,
	lockFile: string,
	kind: "LOCK_EX" | "LOCK_SH" = "LOCK_EX",
) {
	const holder = spawn("python3", ["-c", HOLD_LOCK, lockFile, kind], {
		stdio: ["ignore", "pipe", "ignore"],
	});
	t.after(() => holder.kill());
	await once(holder.stdout, "data");
	return holder;
}
