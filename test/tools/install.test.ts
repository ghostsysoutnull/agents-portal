import assert from "node:assert/strict";
import {
	chmodSync,
	existsSync,
	linkSync,
	lstatSync,
	mkdirSync,
	symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
	REGISTERED_PORT,
	type RunOptions,
	ServiceScene,
} from "./service-scene.ts";

let scene: ServiceScene;
beforeEach(() => {
	scene = new ServiceScene();
});
afterEach(() => scene.remove());

function install(options: RunOptions = {}) {
	return scene.run("portal-service.sh", ["install"], options);
}

const trial = {
	PORTAL_SERVICE: "agents-portal-trial",
	PORT: "4271",
	DATABASE_FILE: "/tmp/trial.sqlite",
};

test("install makes the service's folder, with no branch, at main of origin", () => {
	const pushed = scene.git(scene.main, "rev-parse", "origin/main");

	install();

	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.equal(scene.git(scene.serviceFolder, "branch", "--show-current"), "");
});

test("install installs the service's dependencies in its folder", () => {
	install();

	assert.ok(scene.calls().includes(`npm ci in ${scene.serviceFolder}`));
});

test("install writes a service that runs the service's folder with no settings of its own", () => {
	install();

	const unit = scene.read(scene.unitFile);
	assert.match(
		unit,
		new RegExp(`^WorkingDirectory=${scene.serviceFolder}$`, "m"),
	);
	assert.match(
		unit,
		new RegExp(
			`^ExecStart=/usr/bin/env bash ${scene.serviceFolder}/tools/start-portal.sh$`,
			"m",
		),
	);
	assert.doesNotMatch(unit, /Environment=/);
});

test("install turns the service on, starts it and says the portal answers", () => {
	const run = install();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`OK: the portal answers on http://127.0.0.1:4270\nOK: the service is installed, in ${scene.unitFile}\n`,
	);
	assert.ok(scene.calls().includes("systemctl enable --quiet agents-portal"));
	assert.ok(scene.isActive());
});

test("install moves a record that is still in the main folder's data/, and says what it moved", () => {
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");
	scene.write(join(scene.oldRecordFolder, "portal.telegram.json"), "the bot");

	const run = install();

	assert.match(
		run.stdout,
		new RegExp(
			`^OK: moved portal.telegram.json, portal.sqlite from ${scene.oldRecordFolder} to ${scene.recordFolder}$`,
			"m",
		),
	);
	assert.equal(scene.read(scene.realRecord), "the record");
	assert.ok(!existsSync(join(scene.oldRecordFolder, "portal.sqlite")));
});

test("install stops and turns off the service before it moves the record, while the portal ran as its folder was made", () => {
	scene.write(scene.unitFile, "[Service]\nWorkingDirectory=/the/main/folder\n");
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");

	install();

	const calls = scene.calls();
	assert.ok(
		calls.indexOf(`npm ci in ${scene.serviceFolder}`) <
			calls.indexOf("systemctl disable --now --quiet agents-portal"),
	);
	assert.ok(
		calls.indexOf("systemctl disable --now --quiet agents-portal") <
			calls.indexOf("systemctl enable --quiet agents-portal"),
	);
});

test("install writes the path of the service's folder into service-folder beside the record", () => {
	install();

	assert.equal(
		scene.read(join(scene.recordFolder, "service-folder")),
		`${scene.serviceFolder}\n`,
	);
});

test("install writes service-folder before it writes the service", () => {
	scene.write(join(scene.recordFolder, "service-folder"), "");
	chmodSync(join(scene.recordFolder, "service-folder"), 0o444);

	const run = install();

	assert.match(
		run.stderr,
		/FAILED: .*service-folder could not be written, and the portal opens the real record only with it; run install again once it can be\n$/,
	);
	assert.ok(!existsSync(scene.unitFile));
});

test("a move that fails leaves the service stopped and turned off, through install itself", () => {
	install();
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");
	scene.write(join(scene.oldRecordFolder, "portal.telegram.json"), "the bot");
	chmodSync(scene.recordFolder, 0o555);
	scene.forgetCalls();

	const run = install();

	chmodSync(scene.recordFolder, 0o755);
	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/The service stays stopped and turned off: run install again to move the rest\n$/,
	);
	assert.ok(
		scene.calls().includes("systemctl disable --now --quiet agents-portal"),
	);
	assert.ok(!scene.calls().some((call) => call.startsWith("systemctl enable")));
	assert.ok(!scene.isActive());
	assert.equal(
		scene.read(join(scene.oldRecordFolder, "portal.sqlite")),
		"the record",
	);
});

test("install with two records names both and changes nothing", () => {
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "one");
	scene.write(scene.realRecord, "two");

	const run = install();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: there are two records, ${scene.oldRecordFolder}/portal.sqlite and ${scene.realRecord}; keep the one that is right, move the other away, and run this again\n`,
	);
	assert.ok(!existsSync(scene.serviceFolder));
	assert.ok(!existsSync(scene.unitFile));
});

test("install is refused when a folder of the service's folder's name is not a worktree of this repository, and leaves it as it is", () => {
	scene.write(join(scene.serviceFolder, "mine.txt"), "Mine.\n");

	const run = install();

	assert.equal(
		run.stderr,
		`FAILED: ${scene.serviceFolder} is not a worktree of this repository; it is left as it is\n`,
	);
	assert.equal(scene.read(join(scene.serviceFolder, "mine.txt")), "Mine.\n");
	assert.ok(!existsSync(scene.unitFile));
});

test("install is refused when the service's folder is a symbolic link to a build worktree, and leaves it", () => {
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
	symlinkSync(second, scene.serviceFolder);

	const run = install();

	assert.equal(
		run.stderr,
		`FAILED: ${scene.serviceFolder} is a symbolic link, not a folder of its own; it is left as it is\n`,
	);
	assert.ok(lstatSync(scene.serviceFolder).isSymbolicLink());
	assert.ok(!existsSync(scene.unitFile));
});

test("install is refused when the service's folder is on a branch, and changes nothing", () => {
	scene.git(
		scene.main,
		"worktree",
		"add",
		"--quiet",
		"-b",
		"service",
		scene.serviceFolder,
		"origin/main",
	);
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");

	const run = install();

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: ${scene.serviceFolder} is on the branch service, so a session may build there; the service's folder has no branch, and it is left as it is: move it away, then run bash tools/portal-service.sh install\n`,
	);
	assert.equal(
		scene.git(scene.serviceFolder, "branch", "--show-current"),
		"service",
	);
	assert.equal(
		scene.read(join(scene.oldRecordFolder, "portal.sqlite")),
		"the record",
	);
	assert.ok(!existsSync(scene.unitFile));
});

test("install takes a service's folder in the middle of a rebase, which has no branch", () => {
	scene.git(
		scene.main,
		"worktree",
		"add",
		"--quiet",
		"-b",
		"service",
		scene.serviceFolder,
		"origin/main",
	);
	scene.stopRebaseAtBreak(scene.serviceFolder);

	const run = install();

	assert.equal(run.code, 0, run.stderr);
	assert.ok(existsSync(scene.unitFile));
});

test("update is refused when the service's folder is not a worktree of this repository", () => {
	install();
	scene.git(scene.main, "worktree", "remove", "--force", scene.serviceFolder);
	mkdirSync(scene.serviceFolder);

	const run = scene.run("portal-service.sh", ["update"]);

	assert.equal(
		run.stderr,
		`FAILED: ${scene.serviceFolder} is not a worktree of this repository; it is left as it is\n`,
	);
});

test("install is refused when port 4270 is taken by a portal outside the service", () => {
	scene.takePort();

	const run = install();

	assert.equal(
		run.stderr,
		"FAILED: port 4270 is taken, most likely by a portal in a terminal; stop that one with Ctrl+C and run this again\n",
	);
});

test("with no systemd, install makes the service's folder and moves the record, and says to start the portal in a terminal", () => {
	const pushed = scene.git(scene.main, "rev-parse", "origin/main");
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");
	scene.takeSystemdAway();

	const run = install();

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`OK: moved portal.sqlite from ${scene.oldRecordFolder} to ${scene.recordFolder}\nOK: the service's folder holds ${pushed.slice(0, 7)} "The portal"; this machine has no systemd for user services, so start the portal in a terminal with: bash tools/start-portal.sh\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
	assert.equal(scene.read(scene.realRecord), "the record");
	assert.equal(
		scene.read(join(scene.recordFolder, "service-folder")),
		`${scene.serviceFolder}\n`,
	);
	assert.ok(!existsSync(scene.unitFile));
	assert.ok(
		scene
			.calls()
			.every(
				(call) =>
					!call.startsWith("systemctl") ||
					call === "systemctl show-environment",
			),
	);
});

test("with no systemd, install is refused while a portal holds port 4270", () => {
	scene.takeSystemdAway();
	scene.takePort();

	const run = install();

	assert.equal(
		run.stderr,
		"FAILED: port 4270 is taken, most likely by a portal in a terminal; stop that one with Ctrl+C and run this again\n",
	);
	assert.ok(!existsSync(scene.serviceFolder));
});

test("with no systemd, install refuses two records", () => {
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "one");
	scene.write(scene.realRecord, "two");
	scene.takeSystemdAway();

	const run = install();

	assert.equal(run.code, 1);
	assert.match(run.stderr, /^FAILED: there are two records/);
});

test("with no systemd, a second portal is refused", () => {
	scene.takeSystemdAway();

	const run = install({ extra: trial });

	assert.equal(
		run.stderr,
		"FAILED: this machine has no systemd for user services; run bash tools/start-portal.sh in a terminal instead\n",
	);
});

test("uninstall removes the service alone, and leaves its folder and the record", () => {
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");
	install();

	const run = scene.run("portal-service.sh", ["uninstall"]);

	assert.equal(
		run.stdout,
		"OK: the service is removed. Its folder and its record are left as they are.\n",
	);
	assert.ok(!existsSync(scene.unitFile));
	assert.ok(existsSync(scene.serviceFolder));
	assert.equal(scene.read(scene.realRecord), "the record");
});

test("a second portal is refused without a PORT of its own", () => {
	const run = install({
		extra: {
			PORTAL_SERVICE: "agents-portal-trial",
			DATABASE_FILE: "/tmp/trial.sqlite",
		},
	});

	assert.equal(
		run.stderr,
		"FAILED: a second portal needs a PORT and a DATABASE_FILE of its own; give both beside PORTAL_SERVICE=agents-portal-trial\n",
	);
});

test("a second portal is refused without a DATABASE_FILE of its own", () => {
	const run = install({
		extra: { PORTAL_SERVICE: "agents-portal-trial", PORT: "4271" },
	});

	assert.equal(run.code, 1);
	assert.match(run.stderr, /needs a PORT and a DATABASE_FILE of its own/);
});

test("a second portal is refused on the real record", () => {
	const run = install({ extra: { ...trial, DATABASE_FILE: scene.realRecord } });

	assert.equal(
		run.stderr,
		"FAILED: DATABASE_FILE names the real record; a second portal needs a data file of its own\n",
	);
});

test("a second portal is refused on a hard link to the real record", () => {
	scene.write(scene.realRecord, "the record");
	const hardLink = join(scene.folder, "copy.sqlite");
	linkSync(scene.realRecord, hardLink);

	const run = install({ extra: { ...trial, DATABASE_FILE: hardLink } });

	assert.equal(
		run.stderr,
		"FAILED: DATABASE_FILE names the real record; a second portal needs a data file of its own\n",
	);
});

test("a second portal runs the folder install is run in, with its port and data file, and moves no record", () => {
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");

	const run = install({ extra: trial });

	const unit = scene.read(
		join(scene.home, ".config/systemd/user/agents-portal-trial.service"),
	);
	assert.equal(run.code, 0);
	assert.match(unit, new RegExp(`^WorkingDirectory=${scene.main}$`, "m"));
	assert.match(unit, /^Environment=PORT=4271$/m);
	assert.match(unit, /^Environment=DATABASE_FILE=\/tmp\/trial.sqlite$/m);
	assert.equal(
		scene.read(join(scene.oldRecordFolder, "portal.sqlite")),
		"the record",
	);
	assert.ok(!existsSync(scene.serviceFolder));
});

test("a second portal's update runs no worktree script, though .mcp.json names its port", () => {
	scene.makeServiceFolder();
	install({
		extra: { ...trial, PORT: REGISTERED_PORT },
		cwd: scene.serviceFolder,
	});
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = scene.run("portal-service.sh", ["update"], {
		extra: { PORTAL_SERVICE: "agents-portal-trial" },
	});

	assert.equal(
		run.stdout,
		`OK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the portal was restarted and answers on http://127.0.0.1:${REGISTERED_PORT}\n`,
	);
});

test("a second portal installed from a service's folder is brought to the pushed code by update under its name", () => {
	scene.makeServiceFolder();
	install({ extra: trial, cwd: scene.serviceFolder });
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = scene.run("portal-service.sh", ["update"], {
		extra: { PORTAL_SERVICE: "agents-portal-trial" },
	});

	assert.equal(
		run.stdout,
		`OK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the portal was restarted and answers on http://127.0.0.1:4271\n`,
	);
	assert.equal(scene.headOfServiceFolder(), pushed);
});

test("restart keeps the commit of the service's folder when the portal answers", () => {
	install();
	const moved = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.moveServiceFolder(moved);

	scene.run("portal-service.sh", ["restart"]);

	assert.equal(scene.answeredCommit(), moved);
});

test("start of a service that was not active keeps the commit when the portal answers", () => {
	install();
	scene.run("portal-service.sh", ["stop"]);
	const moved = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.moveServiceFolder(moved);

	const run = scene.run("portal-service.sh", ["start"]);

	assert.equal(run.stdout, "OK: the portal answers on http://127.0.0.1:4270\n");
	assert.equal(scene.answeredCommit(), moved);
});

test("start of a service that runs already keeps no commit", () => {
	install();
	const installed = scene.headOfServiceFolder();
	const moved = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });
	scene.moveServiceFolder(moved);

	scene.run("portal-service.sh", ["start"]);

	assert.equal(scene.answeredCommit(), installed);
});

test("restart on which the portal does not answer keeps no commit", () => {
	install();
	const installed = scene.headOfServiceFolder();
	const moved = scene.commit("Break it", { "src/main.ts": "// Broken.\n" });
	scene.moveServiceFolder(moved);
	scene.breakCommits(moved);

	const run = scene.run("portal-service.sh", ["restart"]);

	assert.match(
		run.stderr,
		/^FAILED: the portal does not answer on port 4270; its last lines are above\n$/,
	);
	assert.equal(scene.answeredCommit(), installed);
});
