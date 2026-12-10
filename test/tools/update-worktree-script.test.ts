import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
	NOT_ANSWERED,
	REGISTERED_PORT,
	ServiceScene,
} from "./service-scene.ts";

// The service answers on the port the scene's .mcp.json names, where no
// portal listens: the worktree script's install finds none.
let scene: ServiceScene;
beforeEach(() => {
	scene = new ServiceScene();
	scene.run("portal-service.sh", ["install"], {
		extra: { PORT: REGISTERED_PORT },
	});
	scene.forgetCalls();
});
afterEach(() => scene.remove());

function update() {
	return scene.run("portal-service.sh", ["update"]);
}

function copyInClone(): string {
	return join(scene.main, ".git/agents-portal-worktrees/worktree.py");
}

// What the worktree script's install wrote, or why it was not run: the lines
// before update's own last line.
function installLines(stdout: string): string {
	return stdout.trimEnd().split("\n").slice(0, -1).join("\n");
}

test("update of the real service on the port .mcp.json names runs the worktree script's install, and writes its line before its own last line", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`${NOT_ANSWERED}\nOK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the portal was restarted and answers on http://127.0.0.1:${REGISTERED_PORT}\n`,
	);
	assert.equal(run.stderr, "");
});

test("update runs the worktree script of the service's folder, once it is at the pushed code", () => {
	const script = join(scene.main, "templates/worktree-script.py");
	const pushedScript = `${scene.read(script)}# A newer script.\n`;
	scene.commit("A newer script", {
		"templates/worktree-script.py": pushedScript,
	});
	scene.write(script, `${pushedScript}# A session's own change.\n`);

	update();

	assert.equal(scene.read(copyInClone()), pushedScript);
});

test("update runs install with the service's folder as its working folder, whatever folder it is run from", () => {
	scene.write(join(scene.main, ".mcp.json"), "{}\n");

	const run = update();

	assert.equal(installLines(run.stdout), NOT_ANSWERED);
});

test("update of a stopped service runs the worktree script's install too", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.run("portal-service.sh", ["stop"]);

	const run = update();

	assert.match(run.stdout, /the service is stopped, .*\n$/);
	assert.equal(installLines(run.stdout), NOT_ANSWERED);
});

test("update that restarts nothing runs the worktree script's install too", () => {
	scene.commit("Write it down", { "docs/running.md": "How.\n" });

	const run = update();

	assert.match(run.stdout, /the portal was not restarted, .*\n$/);
	assert.equal(installLines(run.stdout), NOT_ANSWERED);
});

test("update that fails runs no worktree script", () => {
	const pushed = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(pushed);

	const run = update();

	assert.equal(run.code, 1);
	assert.doesNotMatch(run.stdout, /Installed|worktree script/);
	assert.ok(!existsSync(copyInClone()));
});

test("a refusal of the worktree script's install goes on update's standard output, and update ends with 0", () => {
	scene.git(scene.main, "branch", "--quiet", "--unset-upstream");
	scene.git(scene.main, "remote", "add", "second", scene.origin);

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		installLines(run.stdout),
		"Refused: No main branch could be named: name it with --main-branch, such as --main-branch origin/main.",
	);
	assert.equal(run.stderr, "");
});

test("with no python3 to run, update says the worktree script was not installed, and ends with 0", () => {
	scene.standInPython("exit 127");

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		installLines(run.stdout),
		"The worktree script was not installed: python3 could not be run.",
	);
});

test("with python3 that cannot be run, update says the worktree script was not installed, and ends with 0", () => {
	scene.standInPython("exit 126");

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		installLines(run.stdout),
		"The worktree script was not installed: python3 could not be run.",
	);
});

test("install that ends with 2 has its line written, and update ends with 0", () => {
	scene.standInPython(
		"echo \"python3: can't open file 'worktree-script.py'\" >&2; exit 2",
	);

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		installLines(run.stdout),
		"python3: can't open file 'worktree-script.py'",
	);
});

test("with .mcp.json naming another port than the service's, update runs no install and says both ports", () => {
	scene.commit("Another portal", {
		".mcp.json": scene
			.read(join(scene.main, ".mcp.json"))
			.replace(`:${REGISTERED_PORT}/`, ":4999/"),
	});

	const run = update();

	assert.equal(
		installLines(run.stdout),
		`The worktree script was not installed: .mcp.json names port 4999, and this service answers on ${REGISTERED_PORT}.`,
	);
	assert.ok(!existsSync(copyInClone()));
});

test("with .mcp.json naming no address of the portal, update runs no install and says so", () => {
	scene.commit("No registration", { ".mcp.json": "{}\n" });

	const run = update();

	assert.equal(
		installLines(run.stdout),
		"The worktree script was not installed: .mcp.json names no port of the portal.",
	);
	assert.ok(!existsSync(copyInClone()));
});

test("with no .mcp.json in the service's folder, update runs no install and says so", () => {
	scene.git(scene.main, "rm", "--quiet", ".mcp.json");
	scene.git(scene.main, "commit", "--quiet", "--message", "No .mcp.json");
	scene.git(scene.main, "push", "--quiet", "origin", "HEAD:main");

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		installLines(run.stdout),
		"The worktree script was not installed: .mcp.json names no port of the portal.",
	);
	assert.ok(!existsSync(copyInClone()));
});
