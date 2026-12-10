import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { lstatSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { REGISTERED_PORT, ServiceScene } from "./service-scene.ts";

let scene: ServiceScene;
let installed: string;
beforeEach(() => {
	scene = new ServiceScene();
	scene.run("portal-service.sh", ["install"]);
	installed = scene.headOfServiceFolder();
	scene.forgetCalls();
});
afterEach(() => scene.remove());

// The scene's .mcp.json names another port than the service's 4270.
const NOT_INSTALLED = `The worktree script was not installed: .mcp.json names port ${REGISTERED_PORT}, and this service answers on 4270.\n`;

function update() {
	return scene.run("portal-service.sh", ["update"]);
}

function restarts(): string[] {
	return scene.calls().filter((call) => call.startsWith("systemctl restart"));
}

test("update brings the service's folder to a pushed change of the code and restarts the portal", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`${NOT_INSTALLED}OK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the portal was restarted and answers on http://127.0.0.1:4270\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.deepEqual(restarts(), ["systemctl restart agents-portal"]);
});

test("update clears the count of failed starts before it restarts the service", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	update();

	const calls = scene.calls();
	assert.ok(
		calls.indexOf("systemctl reset-failed agents-portal") <
			calls.indexOf("systemctl restart agents-portal"),
	);
});

test("update leaves the portal running when the commits change only docs/, test/, .claude/, .agents-portal/ and CLAUDE.md", () => {
	const pushed = scene.commit("Write it down", {
		"docs/running.md": "How.\n",
		"test/a.test.ts": "// A test.\n",
		".claude/agents/tester.md": "A tester.\n",
		".agents-portal/worktree-steps.sh": "echo steps\n",
		"CLAUDE.md": "The index.\n",
	});

	const run = update();

	assert.equal(
		run.stdout,
		`${NOT_INSTALLED}OK: the service's folder holds ${pushed.slice(0, 7)} "Write it down"; the portal was not restarted, as the new commits change only docs/, test/, .claude/, .agents-portal/ or CLAUDE.md\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.deepEqual(restarts(), []);
});

test("update restarts the portal when a commit beside the docs changes one file it runs", () => {
	scene.commit("Write it down", { "docs/running.md": "How.\n" });
	scene.commit("Change a tool", { "tools/time.sh": "echo\n" });

	const run = update();

	assert.match(run.stdout, /the portal was restarted/);
	assert.deepEqual(restarts(), ["systemctl restart agents-portal"]);
});

test("update with nothing new says the folder holds the commit already, and restarts nothing", () => {
	const run = update();

	assert.equal(
		run.stdout,
		`${NOT_INSTALLED}OK: the service's folder holds ${installed.slice(0, 7)} "The portal" already, and the portal runs it; it was not restarted\n`,
	);
	assert.deepEqual(restarts(), []);
});

test("update installs the dependencies when their list changed", () => {
	scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});

	update();

	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("update does not install the dependencies when their list is as it was", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	update();

	assert.ok(!scene.calls().some((call) => call.startsWith("npm ci")));
});

// npm ci takes away the mark of dependencies installed whole as it starts.
test("update after one stopped in the middle of npm ci installs the dependencies again and restarts", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.moveServiceFolder(pushed);
	scene.forgetInstalledDependencies();

	const run = update();

	assert.match(run.stdout, /the portal was restarted/);
	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("a pushed commit on which the portal does not answer puts the folder back, and the portal answers again on the older one", () => {
	const pushed = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(pushed);

	const run = update();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr.trimEnd().split("\n").at(-1),
		`FAILED: ${pushed.slice(0, 7)} "Break it" did not start; the service's folder is back at ${installed.slice(0, 7)} "The portal", and the portal answers again on it`,
	);
	assert.match(run.stdout, /stand-in: the service's last lines/);
	assert.equal(scene.headOfServiceFolder(), installed);
	assert.ok(scene.isActive());
});

test("when the older commit does not answer either, update says the portal is down", () => {
	const pushed = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(pushed, installed);

	const run = update();

	assert.equal(
		run.stderr.trimEnd().split("\n").at(-1),
		`FAILED: ${pushed.slice(0, 7)} "Break it" did not start, and the portal does not answer on ${installed.slice(0, 7)} "The portal" either; the portal is down`,
	);
});

test("dependencies that cannot be installed put the folder back at the last commit the portal answered on", () => {
	const pushed = scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.breakNpm();

	const run = update();

	assert.equal(
		run.stderr.trimEnd().split("\n").at(-1),
		`FAILED: the dependencies of ${pushed.slice(0, 7)} "A new dependency" could not be installed; the service's folder is back at ${installed.slice(0, 7)} "The portal", and the portal answers again on it`,
	);
	assert.equal(scene.headOfServiceFolder(), installed);
});

test("a commit whose dependencies could not be installed is tried again by the next update", () => {
	const pushed = scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.breakNpm();
	update();
	scene.mendNpm();

	const run = update();

	assert.match(run.stdout, /the portal was restarted/);
	assert.equal(scene.headOfServiceFolder(), pushed);
});

test("a commit that did not start is refused at once the next time, and nothing is restarted", () => {
	const pushed = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(pushed);
	update();
	scene.forgetCalls();

	const run = update();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: ${pushed.slice(0, 7)} "Break it" did not start before, and is not tried twice; push a commit that fixes it, or try it once more with: bash tools/portal-service.sh update again\n`,
	);
	assert.deepEqual(restarts(), []);
	assert.equal(scene.headOfServiceFolder(), installed);
});

test("a commit pushed after one that did not start is tried", () => {
	const broken = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(broken);
	update();
	const fixed = scene.commit("Fix it", { "src/main.ts": "// Fixed.\n" });

	const run = update();

	assert.match(run.stdout, /the portal was restarted/);
	assert.equal(scene.headOfServiceFolder(), fixed);
});

test("update is refused when origin is not reached, and nothing changes", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.git(
		scene.main,
		"remote",
		"set-url",
		"origin",
		join(scene.folder, "gone.git"),
	);

	const run = update();

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/FAILED: origin is not reached, so nothing changed; run this again when it is\n$/,
	);
	assert.equal(scene.headOfServiceFolder(), installed);
});

test("update is refused when the service is not installed", () => {
	scene.run("portal-service.sh", ["uninstall"]);

	const run = update();

	assert.equal(
		run.stderr,
		"FAILED: the service is not installed; run: bash tools/portal-service.sh install\n",
	);
});

test("a service stopped with stop is not started by update, which brings its folder to the pushed code", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.run("portal-service.sh", ["stop"]);
	scene.forgetCalls();

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`${NOT_INSTALLED}OK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the service is stopped, and the portal runs it once it is started with: bash tools/portal-service.sh start\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.deepEqual(restarts(), []);
	assert.ok(!scene.isActive());
	assert.equal(scene.answeredCommit(), installed);
});

test("a second update of a stopped service with nothing new installs nothing", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.run("portal-service.sh", ["stop"]);
	update();
	scene.forgetCalls();

	const run = update();

	assert.equal(run.code, 0);
	assert.ok(!scene.calls().some((call) => call.startsWith("npm ci")));
});

test("update is refused when the service's folder is a symbolic link to a build worktree, and leaves both as they are", () => {
	const second = join(scene.folder, "agents-portal-second");
	scene.git(
		scene.main,
		"worktree",
		"add",
		"--quiet",
		"-b",
		"second",
		second,
		"origin/main",
	);
	scene.git(scene.main, "worktree", "remove", "--force", scene.serviceFolder);
	symlinkSync(second, scene.serviceFolder);
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = update();

	assert.equal(
		run.stderr,
		`FAILED: ${scene.serviceFolder} is a symbolic link, not a folder of its own; it is left as it is\n`,
	);
	assert.equal(scene.git(second, "branch", "--show-current"), "second");
	assert.ok(lstatSync(scene.serviceFolder).isSymbolicLink());
});

for (const [machine, prepareMachine] of [
	["with systemd", () => {}],
	["with no systemd", () => scene.takeSystemdAway()],
] as const) {
	test(`${machine}, update is refused when the service's folder is on a branch, and changes nothing`, () => {
		prepareMachine();
		scene.git(scene.serviceFolder, "switch", "--quiet", "-c", "service");
		scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
		scene.forgetCalls();

		const run = update();

		assert.equal(run.code, 1);
		assert.equal(
			run.stderr,
			`FAILED: ${scene.serviceFolder} is on the branch service, so a session may build there; the service's folder has no branch, and it is left as it is: move it away, then run bash tools/portal-service.sh install\n`,
		);
		assert.equal(scene.headOfServiceFolder(), installed);
		assert.equal(
			scene.git(scene.serviceFolder, "branch", "--show-current"),
			"service",
		);
		assert.deepEqual(restarts(), []);
	});
}

test("update takes a service's folder in the middle of a rebase, which has no branch", () => {
	scene.git(scene.serviceFolder, "switch", "--quiet", "-c", "service");
	scene.stopRebaseAtBreak(scene.serviceFolder);
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = update();

	assert.equal(run.code, 0, run.stderr);
	assert.equal(scene.headOfServiceFolder(), pushed);
});

test("a service's folder on a branch with origin not reached is refused for origin, as the fetch comes first", () => {
	scene.git(scene.serviceFolder, "switch", "--quiet", "-c", "service");
	scene.git(
		scene.main,
		"remote",
		"set-url",
		"origin",
		join(scene.folder, "gone.git"),
	);

	const run = update();

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/\nFAILED: origin is not reached, so nothing changed; run this again when it is\n$/,
	);
	assert.doesNotMatch(run.stderr, /is on the branch/);
	assert.equal(
		scene.git(scene.serviceFolder, "branch", "--show-current"),
		"service",
	);
});

test("a service stopped with stop gets the dependencies of the pushed code from update", () => {
	scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.run("portal-service.sh", ["stop"]);

	update();

	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("a portal that is down after a push that did not start, with no older commit that starts, is brought up by the mended push", () => {
	const broken = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(broken, installed);
	const down = update();
	const mended = scene.commit("Mend it", { "src/main.ts": "// Mended.\n" });

	const run = update();

	assert.match(down.stderr, /the portal is down\n$/);
	assert.equal(
		run.stdout,
		`${NOT_INSTALLED}OK: the service's folder holds ${mended.slice(0, 7)} "Mend it"; the portal was restarted and answers on http://127.0.0.1:4270\n`,
	);
	assert.ok(scene.isActive());
});

test("a service that failed is started by update with nothing new pushed", () => {
	scene.breakCommits(installed);
	scene.run("portal-service.sh", ["restart"]);
	scene.breakCommits();
	scene.forgetCalls();

	const run = update();

	assert.match(run.stdout, /the portal was restarted/);
	assert.deepEqual(restarts(), ["systemctl restart agents-portal"]);
});

test("update makes the dependencies whole when the new commits change only the docs", () => {
	scene.commit("Write it down", { "docs/running.md": "How.\n" });
	scene.forgetInstalledDependencies();

	const run = update();

	assert.match(run.stdout, /the portal was not restarted/);
	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("update makes the dependencies whole when nothing new was pushed", () => {
	scene.forgetInstalledDependencies();

	const run = update();

	assert.match(run.stdout, /already/);
	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
	assert.deepEqual(restarts(), []);
});

test("when the dependencies of the pushed and of the older commit both cannot be installed, nothing is restarted and update asks whether the portal answers", () => {
	const pushed = scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.forgetInstalledDependencies();
	scene.breakNpm();

	const run = update();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr.trimEnd().split("\n").at(-1),
		`FAILED: the dependencies of ${pushed.slice(0, 7)} "A new dependency" could not be installed, and the dependencies of ${installed.slice(0, 7)} "The portal" could not be installed either, so the portal was not restarted on it; the portal still answers`,
	);
	assert.deepEqual(restarts(), []);
});

test("when neither commit's dependencies can be installed and the portal is not up, update says it does not answer", () => {
	scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.breakCommits(installed);
	scene.run("portal-service.sh", ["restart"]);
	scene.forgetInstalledDependencies();
	scene.breakNpm();

	const run = update();

	assert.match(
		run.stderr,
		/, so the portal was not restarted on it; the portal does not answer\n$/,
	);
});

test("update again forgets the commit that did not start and tries it once more", () => {
	const pushed = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.breakCommits(pushed);
	update();
	scene.breakCommits();

	const run = scene.run("portal-service.sh", ["update", "again"]);

	assert.match(run.stdout, /the portal was restarted/);
	assert.equal(scene.headOfServiceFolder(), pushed);
});

test("update with a word other than again is refused", () => {
	const run = scene.run("portal-service.sh", ["update", "now"]);

	assert.equal(run.code, 1);
	assert.equal(run.stderr, "FAILED: update takes no word but again: now\n");
});

test("update is refused when the service runs another folder", () => {
	scene.write(
		scene.unitFile,
		scene.read(scene.unitFile).replaceAll(scene.serviceFolder, scene.main),
	);

	const run = update();

	assert.equal(
		run.stderr,
		`FAILED: the service runs ${scene.main}, not the service's folder ${scene.serviceFolder}, so nothing changed; run: bash tools/portal-service.sh install\n`,
	);
});

test("update is refused when a tracked file is changed in the service's folder, and nothing changes", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.write(join(scene.serviceFolder, "src/main.ts"), "// By hand.\n");

	const run = update();

	assert.equal(
		run.stderr,
		`FAILED: a tracked file is changed in ${scene.serviceFolder}, so nothing changed; see it with: git -C ${scene.serviceFolder} status\n`,
	);
	assert.equal(scene.headOfServiceFolder(), installed);
	assert.equal(
		scene.read(join(scene.serviceFolder, "src/main.ts")),
		"// By hand.\n",
	);
});

test("a file that git does not track in the service's folder is left alone", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.write(join(scene.serviceFolder, "notes.txt"), "Mine.\n");

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.equal(scene.read(join(scene.serviceFolder, "notes.txt")), "Mine.\n");
});

test("with no systemd, update brings the service's folder to main of origin and says to restart the portal in its terminal", () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.takeSystemdAway();
	scene.forgetCalls();

	const run = update();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`OK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; this machine has no systemd for user services, so restart the portal in its terminal, with Ctrl+C and: bash tools/start-portal.sh\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.deepEqual(scene.calls(), ["systemctl show-environment"]);
});

test("with no systemd, update installs the dependencies when their list changed", () => {
	scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.takeSystemdAway();

	update();

	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("with no systemd, dependencies that cannot be installed end update with FAILED", () => {
	const pushed = scene.commit("A new dependency", {
		"package-lock.json": '{ "lockfileVersion": 3, "packages": {} }\n',
	});
	scene.takeSystemdAway();
	scene.breakNpm();

	const run = update();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: the dependencies of ${pushed.slice(0, 7)} "A new dependency" could not be installed in ${scene.serviceFolder}; run this again\n`,
	);
});

test("with no systemd, update is refused when a tracked file is changed in the service's folder", () => {
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.takeSystemdAway();
	scene.write(join(scene.serviceFolder, "src/main.ts"), "// By hand.\n");

	const run = update();

	assert.match(run.stderr, /^FAILED: a tracked file is changed in /);
	assert.equal(scene.headOfServiceFolder(), installed);
});

for (const command of [
	"start",
	"restart",
	"stop",
	"status",
	"logs",
	"uninstall",
]) {
	test(`with no systemd, ${command} is refused`, () => {
		scene.takeSystemdAway();

		const run = scene.run("portal-service.sh", [command]);

		assert.equal(
			run.stderr,
			"FAILED: this machine has no systemd for user services; run bash tools/start-portal.sh in a terminal instead\n",
		);
	});
}

test("update waits while another one holds the lock, then goes on", async () => {
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	const lock = join(scene.main, ".git/portal-service/lock");
	const holder = spawn("flock", [lock, "-c", "echo held; sleep 1"]);
	await new Promise((resolve) => holder.stdout.once("data", resolve));
	const started = performance.now();

	const run = update();

	assert.ok(performance.now() - started >= 800);
	assert.equal(run.code, 0);
	assert.equal(scene.headOfServiceFolder(), pushed);
});

test("update works from any folder of the repository on the same service's folder", () => {
	scene.git(
		scene.main,
		"worktree",
		"add",
		"--quiet",
		"-b",
		"second",
		join(scene.folder, "agents-portal-second"),
		"origin/main",
	);
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = scene.run("portal-service.sh", ["update"], {
		cwd: join(scene.folder, "agents-portal-second"),
	});

	assert.equal(run.code, 0);
	assert.equal(scene.headOfServiceFolder(), pushed);
});
