import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { ServiceScene } from "./service-scene.ts";

let scene: ServiceScene;
beforeEach(() => {
	scene = new ServiceScene();
});
afterEach(() => scene.remove());

test("start-portal.sh with no DATABASE_FILE runs the code of the service's folder on the real record", () => {
	scene.makeServiceFolder();

	const run = scene.run("start-portal.sh", []);

	assert.equal(
		run.stdout,
		`the portal of ${scene.serviceFolder} on ${scene.realRecord}\n`,
	);
});

test("start-portal.sh with no DATABASE_FILE runs the service's folder from another worktree too", () => {
	scene.makeServiceFolder();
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

	const run = scene.run("start-portal.sh", [], { cwd: second });

	assert.equal(
		run.stdout,
		`the portal of ${scene.serviceFolder} on ${scene.realRecord}\n`,
	);
});

test("start-portal.sh with no service's folder yet is refused and names install", () => {
	const run = scene.run("start-portal.sh", []);

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: there is no service's folder at ${scene.serviceFolder} yet; make it with: bash tools/portal-service.sh install\n`,
	);
});

test("start-portal.sh is refused while the record is still in the main folder's data/, and names install", () => {
	scene.makeServiceFolder();
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");

	const run = scene.run("start-portal.sh", []);

	assert.equal(
		run.stderr,
		`FAILED: the record is still in ${scene.oldRecordFolder}; move it with: bash tools/portal-service.sh install\n`,
	);
	assert.equal(run.stdout, "");
});

test("start-portal.sh starts the real portal once the record is at the new place, whatever is left in data/", () => {
	scene.makeServiceFolder();
	scene.write(join(scene.oldRecordFolder, "portal.telegram.json"), "the bot");
	scene.write(scene.realRecord, "the record");

	const run = scene.run("start-portal.sh", []);

	assert.equal(run.code, 0);
});

test("start-portal.sh with DATABASE_FILE runs the code of its own folder on that file", () => {
	const run = scene.run("start-portal.sh", [], {
		extra: { DATABASE_FILE: "/tmp/trial.sqlite" },
	});

	assert.equal(
		run.stdout,
		`the portal of ${scene.main} on /tmp/trial.sqlite\n`,
	);
});

test("telegram.sh with no DATABASE_FILE runs the code of the service's folder on the real record", () => {
	scene.makeServiceFolder();

	const run = scene.run("telegram.sh", ["status"]);

	assert.equal(
		run.stdout,
		`node src/telegram/telegram-command.ts status in ${scene.serviceFolder} on ${scene.realRecord}\n`,
	);
});

test("telegram.sh with no service's folder yet is refused and names install", () => {
	const run = scene.run("telegram.sh", ["status"]);

	assert.equal(
		run.stderr,
		`FAILED: there is no service's folder at ${scene.serviceFolder} yet; make it with: bash tools/portal-service.sh install\n`,
	);
});

test("telegram.sh is refused while the record is still in the main folder's data/, and names install", () => {
	scene.makeServiceFolder();
	scene.write(join(scene.oldRecordFolder, "portal.sqlite"), "the record");

	const run = scene.run("telegram.sh", ["status"]);

	assert.equal(
		run.stderr,
		`FAILED: the record is still in ${scene.oldRecordFolder}; move it with: bash tools/portal-service.sh install\n`,
	);
	assert.equal(run.stdout, "");
});

test("telegram.sh with DATABASE_FILE runs the code of its own folder beside that file", () => {
	const run = scene.run("telegram.sh", ["status"], {
		extra: { DATABASE_FILE: "/tmp/trial.sqlite" },
	});

	assert.equal(
		run.stdout,
		`node src/telegram/telegram-command.ts status in ${scene.main} on /tmp/trial.sqlite\n`,
	);
});

for (const command of ["ready", "remove"]) {
	test(`worktree.sh ${command} refuses the name service, and makes nothing`, () => {
		const run = scene.run("worktree.sh", [command, "service"]);

		assert.equal(run.code, 1);
		assert.equal(
			run.stderr,
			"FAILED: service is the name of the folder the portal runs, which no session builds in; choose another name\n",
		);
		assert.equal(
			scene.git(scene.main, "worktree", "list").split("\n").length,
			1,
		);
	});
}

test("worktree.sh ready still makes a worktree of another name, with its dependencies", () => {
	const run = scene.run("worktree.sh", ["ready", "second"]);

	assert.equal(run.code, 0);
	assert.ok(
		scene
			.calls()
			.includes(`npm ci in ${join(scene.folder, "agents-portal-second")}`),
	);
});
