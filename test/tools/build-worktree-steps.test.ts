import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { ServiceScene } from "./service-scene.ts";

// This build's own steps for a worktree, .agents-portal/worktree-steps.sh,
// run in a worktree of the scene's repository.
let scene: ServiceScene;
let worktree: string;
beforeEach(() => {
	scene = new ServiceScene();
	worktree = join(scene.folder, "agents-portal-ui");
	scene.git(
		scene.main,
		"worktree",
		"add",
		"--quiet",
		"-b",
		"ui",
		worktree,
		"origin/main",
	);
});
afterEach(() => scene.remove());

function installs(): string[] {
	return scene.calls().filter((call) => call.startsWith("npm ci"));
}

test("the steps install the dependencies of the folder they run in", () => {
	const run = scene.runSteps(worktree);

	assert.equal(run.code, 0, run.stderr);
	assert.deepEqual(installs(), [`npm ci in ${worktree}`]);
});

test("the steps install nothing when the list of dependencies is as it was", () => {
	scene.runSteps(worktree);
	scene.forgetCalls();

	const run = scene.runSteps(worktree);

	assert.equal(run.code, 0, run.stderr);
	assert.deepEqual(installs(), []);
});

test("the steps fail when npm ci fails", () => {
	scene.breakNpm();

	const run = scene.runSteps(worktree);

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: the dependencies could not be installed in ${worktree}\n`,
	);
});

test("the steps fail when nvm is not there", () => {
	const run = scene.runSteps(worktree, {
		NVM_DIR: join(scene.folder, "no-nvm"),
	});

	assert.equal(run.code, 1);
	assert.match(run.stderr, /^FAILED: could not load nvm from /m);
});

test("a worktree that the worktree script makes gets its dependencies from these steps", () => {
	runWorktreeScript("install");
	scene.forgetCalls();

	const run = runWorktreeScript("make", "api");

	assert.equal(run.status, 0, run.stderr);
	assert.deepEqual(installs(), [
		`npm ci in ${join(scene.folder, "agents-portal-api")}`,
	]);
});

test("a worktree that the worktree script brings up to date gets its new dependencies from these steps", () => {
	runWorktreeScript("install");
	runWorktreeScript("make", "api");
	scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.forgetCalls();

	const run = runWorktreeScript("bring-up-to-date", "api");

	assert.equal(run.status, 0, run.stderr);
	assert.deepEqual(installs(), [
		`npm ci in ${join(scene.folder, "agents-portal-api")}`,
	]);
});

function runWorktreeScript(...args: string[]) {
	return spawnSync("python3", ["templates/worktree-script.py", ...args], {
		cwd: scene.main,
		env: scene.environment(),
		encoding: "utf8",
	});
}
