import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { installedScene, sceneWithPortal } from "./scene.ts";

test("uninstall removes the hook, the copy and the states, and a commit then reaches nothing", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const statesBefore = portal.statesPosted();

	const run = await repositories.script(clone, "uninstall");
	await repositories.commit(clone, "AP-1: after uninstall");
	await repositories.send(clone);

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the hook is removed.\n",
		stderr: "",
	});
	assert.equal(portal.statesPosted(), statesBefore);
	const hooks = readdirSync(join(clone, ".git", "hooks"));
	assert.ok(!hooks.includes("reference-transaction"));
	assert.ok(!hooks.includes("agents-portal-repository.py"));
	assert.ok(!existsSync(join(clone, ".git", "agents-portal-states")));
});

test("uninstall with nothing installed says the same line", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl());

	const run = await repositories.script(clone, "uninstall");

	assert.deepEqual(run, {
		code: 0,
		stdout: "OK: the hook is removed.\n",
		stderr: "",
	});
});

test("uninstall refuses a hook that is not the script's, and leaves it", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const clone = await repositories.emptyClone("work", portal.mcpUrl());
	const hook = join(clone, ".git", "hooks", "reference-transaction");
	writeFileSync(hook, "#!/bin/sh\nexit 0\n");

	const run = await repositories.script(clone, "uninstall");

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/^Refused: the hooks folder has a reference-transaction hook of its own/,
	);
	assert.equal(readFileSync(hook, "utf8"), "#!/bin/sh\nexit 0\n");
});
