import assert from "node:assert/strict";
import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { writeRegistration } from "./repositories.ts";
import { ServedPortal } from "./served-portal.ts";
import { StandInPortal } from "./stand-in-portal.ts";
import { WORKTREE_SCRIPT, WorktreeClones } from "./worktree-clones.ts";

// Never the real portal's address. Port 9 is one where nothing listens.
const NO_PORTAL_URL = "http://127.0.0.1:9/mcp/AP";

const NOT_ANSWERED =
	"Installed. The portal did not answer: run install again when it runs.\n";

// Each test's portal is a stand-in that takes every call, unless it says.
async function standIn(t: TestContext): Promise<StandInPortal> {
	const portal = await StandInPortal.start();
	t.after(() => portal.stop());
	return portal;
}

async function servedPortal(t: TestContext): Promise<ServedPortal> {
	const portal = await ServedPortal.start();
	t.after(() => portal.stop());
	return portal;
}

function mainBranchOf(clones: WorktreeClones, clone: string) {
	return clones.git(clone, "config", "--get", "agents-portal.mainBranch");
}

async function install(
	clones: WorktreeClones,
	cwd: string,
	...options: string[]
) {
	return clones.script(cwd, ["install", ...options]);
}

test("install with the portal running says the portal knows the clone, and its main branch", async (t) => {
	const portal = await servedPortal(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	writeRegistration(clone, portal.mcpUrl());
	await clones.commitFile(clone, ".gitignore", ".mcp.json\n");

	const run = await install(clones, clone);

	assert.deepEqual(run, {
		code: 0,
		stdout: `OK: the portal knows this clone at ${clone}, and its main branch is origin/main.\n`,
		stderr: "",
	});
	const located = await portal.events("clone-located");
	assert.deepEqual(
		located.map(({ details }) => details),
		[{ folder: clone }],
	);
});

test("install sends the main folder, with every symbolic link followed, from a worktree reached through a link", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	const link = clones.path("link-to-ui");
	symlinkSync(ui, link);
	writeRegistration(ui, portal.mcpUrl());

	const run = await install(clones, link);

	assert.equal(run.code, 0, run.stderr);
	assert.deepEqual(
		portal.calls.map(({ method, path, body }) => ({ method, path, body })),
		[
			{
				method: "POST",
				path: "/api/projects/AP/clone",
				body: { folder: clone },
			},
		],
	);
});

test("install run in a worktree puts its copy in the clone's own folder, which all worktrees share", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	const ui = await clones.worktree(clone, "ui");
	writeRegistration(ui, NO_PORTAL_URL);

	const run = await install(clones, ui);

	assert.equal(run.code, 0, run.stderr);
	assert.ok(existsSync(copyIn(clone)));
});

test("install works in a clone that keeps its hooks elsewhere, and writes no hook", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.git(clone, "config", "core.hooksPath", "elsewhere");
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await install(clones, clone);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(existsSync(join(clone, "elsewhere")), false);
});

test("install names the branch --main-branch names first, over the config", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/main");
	writeRegistration(clone, portal.mcpUrl());

	const run = await install(clones, clone, "--main-branch", "main");

	assert.equal(run.code, 0, run.stderr);
	assert.equal(await mainBranchOf(clones, clone), "main");
	assert.match(run.stdout, /and its main branch is main\.\n$/);
});

test("install keeps the branch the config names, over the one the main folder's branch follows", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "main");
	writeRegistration(clone, portal.mcpUrl());

	await install(clones, clone);

	assert.equal(await mainBranchOf(clones, clone), "main");
});

// Git refuses a write of the config while config.lock is there, as while a
// make writes it.
test("install writes the main branch in the config only when it differs from the one there", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	await clones.nameMainBranch(clone, "main");
	writeRegistration(clone, NO_PORTAL_URL);
	writeFileSync(join(clone, ".git", "config.lock"), "");

	const run = await install(clones, clone);

	assert.deepEqual(run, { code: 0, stdout: NOT_ANSWERED, stderr: "" });
});

test("install passes over a config that names a branch that is not there", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.nameMainBranch(clone, "origin/gone");
	writeRegistration(clone, portal.mcpUrl());

	await install(clones, clone);

	assert.equal(await mainBranchOf(clones, clone), "origin/main");
});

test("install takes the branch the main folder's branch follows, before the remote's branch of its name", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.git(clone, "push", "-q", "origin", "main:trunk");
	await clones.git(clone, "branch", "-q", "--set-upstream-to", "origin/trunk");
	writeRegistration(clone, portal.mcpUrl());

	await install(clones, clone);

	assert.equal(await mainBranchOf(clones, clone), "origin/trunk");
});

test("install takes the remote's branch of the main folder's branch's name, when that branch follows none", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.git(clone, "branch", "-q", "--unset-upstream");
	writeRegistration(clone, portal.mcpUrl());

	await install(clones, clone);

	assert.equal(await mainBranchOf(clones, clone), "origin/main");
});

test("install takes the main folder's own branch in a clone with no remote", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, portal.mcpUrl());

	await install(clones, clone);

	assert.equal(await mainBranchOf(clones, clone), "main");
});

test("install with no source of a main branch is refused, and says to name one, with nothing written", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	await clones.git(clone, "branch", "-q", "--unset-upstream");
	await clones.git(clone, "remote", "add", "second", clones.path("remote.git"));
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await install(clones, clone);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"Refused: No main branch could be named: name it with --main-branch, such as --main-branch origin/main.\n",
	});
	assertNothingWritten(clone);
});

test("install refuses a branch --main-branch names that the clone does not have", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneOfOrigin();
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await install(clones, clone, "--main-branch", "origin/trunk");

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "Refused: The branch origin/trunk is not there.\n",
	});
	assertNothingWritten(clone);
});

test("install refuses a folder with no registration of the portal, before anything else", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();

	const run = await install(clones, folder);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr:
			"Refused: .mcp.json at the top of the working tree has no url of the server agents-portal under mcpServers that ends in /mcp/{project}.\n",
	});
});

test("install refuses a folder in no git clone", async (t) => {
	const clones = new WorktreeClones(t);
	const folder = clones.path();
	writeRegistration(folder, NO_PORTAL_URL);

	const run = await install(clones, folder);

	assert.equal(run.code, 1);
	assert.equal(run.stderr, `Refused: ${folder} is in no git clone.\n`);
});

test("install refuses a bare clone, run in a worktree of it", async (t) => {
	const clones = new WorktreeClones(t);
	const bare = clones.path("bare.git");
	await clones.git(clones.path(), "init", "-q", "--bare", "-b", "main", bare);
	const seed = await clones.cloneWithNoRemote("seed");
	await clones.git(seed, "push", "-q", bare, "main");
	const worktree = clones.path("bare-ui");
	await clones.git(bare, "worktree", "add", "-q", "-b", "ui", worktree);
	writeRegistration(worktree, NO_PORTAL_URL);

	const run = await install(clones, worktree);

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "Refused: A bare clone has no main folder.\n",
	});
	assert.equal(existsSync(join(bare, "agents-portal-worktrees")), false);
});

test("install refused by the portal says the portal's line, and leaves what it wrote before", async (t) => {
	const portal = await servedPortal(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, portal.mcpUrl("ZZ"));

	const run = await install(clones, clone);

	assert.deepEqual(
		[run.code, run.stderr],
		[1, "Refused: There is no project with the key ZZ: create it first.\n"],
	);
	assert.equal(await mainBranchOf(clones, clone), "main");
	assert.ok(existsSync(copyIn(clone)));
});

test("install copies itself to worktree.py in its own folder of the clone, and writes the copy anew when run again", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, NO_PORTAL_URL);
	const template = readFileSync(WORKTREE_SCRIPT, "utf8");

	await install(clones, clone);
	writeFileSync(copyIn(clone), "# an older copy\n");
	await install(clones, clone);

	assert.equal(readFileSync(copyIn(clone), "utf8"), template);
});

test("install run from its copy in the clone works as the template does", async (t) => {
	const portal = await standIn(t);
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, NO_PORTAL_URL);
	await install(clones, clone);
	writeRegistration(clone, portal.mcpUrl());

	const run = await clones.repositories.run(clone, [
		"python3",
		copyIn(clone),
		"install",
	]);

	assert.equal(run.code, 0, run.stderr);
	assert.equal(
		readFileSync(copyIn(clone), "utf8"),
		readFileSync(WORKTREE_SCRIPT, "utf8"),
	);
});

test("install with no portal at the address says it installed, and that the portal did not answer", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await install(clones, clone);

	assert.deepEqual(run, { code: 0, stdout: NOT_ANSWERED, stderr: "" });
	assert.equal(await mainBranchOf(clones, clone), "main");
});

test("install waits for the portal no longer than its limit", async (t) => {
	const portal = await StandInPortal.start(() => "never");
	t.after(() => portal.stop());
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, portal.mcpUrl());
	const startedAt = performance.now();

	const run = await clones.script(clone, ["install"], {
		PORTAL_SCRIPT_TIMEOUT: "0.5",
	});

	assert.deepEqual(run, { code: 0, stdout: NOT_ANSWERED, stderr: "" });
	assert.ok(performance.now() - startedAt < 5_000);
});

test("install takes --main-branch alone", async (t) => {
	const clones = new WorktreeClones(t);
	const clone = await clones.cloneWithNoRemote();
	writeRegistration(clone, NO_PORTAL_URL);

	const run = await install(clones, clone, "--json");

	assert.equal(run.code, 2);
	assertNothingWritten(clone);
});

function copyIn(clone: string): string {
	return join(clone, ".git", "agents-portal-worktrees", "worktree.py");
}

function assertNothingWritten(clone: string): void {
	assert.equal(
		existsSync(join(clone, ".git", "agents-portal-worktrees")),
		false,
	);
	const config = readFileSync(join(clone, ".git", "config"), "utf8");
	assert.doesNotMatch(config, /agents-portal/);
}
