import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { NodeInstallScene } from "./node-install-scene.ts";

let scene: NodeInstallScene;
beforeEach(() => {
	scene = new NodeInstallScene();
	scene.writeNvmrc("v26.14.0\n");
});
afterEach(() => scene.remove());

test("run from the top of the repository, it installs the Node that .nvmrc names", () => {
	const run = scene.run(scene.repository, "tools/install-node.sh");

	assert.equal(run.code, 0, run.stderr);
	assert.ok(scene.calls().includes("nvm install v26.14.0"));
});

test("run from its own folder, it installs the Node that .nvmrc at the top of the repository names", () => {
	const run = scene.run(join(scene.repository, "tools"), "install-node.sh");

	assert.equal(run.code, 0, run.stderr);
	assert.ok(scene.calls().includes("nvm install v26.14.0"));
});

test("run from another folder, it installs the Node of the repository's .nvmrc, not of that folder's", () => {
	scene.writeNvmrc("v24.0.0\n", scene.elsewhere);

	const run = scene.run(
		scene.elsewhere,
		join(scene.repository, "tools/install-node.sh"),
	);

	assert.equal(run.code, 0, run.stderr);
	assert.ok(scene.calls().includes("nvm install v26.14.0"));
	assert.ok(!scene.calls().some((call) => call.includes("v24.0.0")));
});

test("it makes the Node that .nvmrc names nvm's default", () => {
	scene.run(scene.repository, "tools/install-node.sh");

	assert.ok(scene.calls().includes("nvm alias default v26.14.0"));
});

test("a missing .nvmrc fails with its path, before anything is downloaded", () => {
	scene.removeNvmrc();
	scene.uninstallNvm();

	const run = scene.run(scene.repository, "tools/install-node.sh");

	assert.equal(run.code, 1);
	assert.equal(run.stderr, `\nFAILED: no .nvmrc at ${scene.nvmrc}\n`);
	assert.deepEqual(scene.calls(), []);
});

test("an .nvmrc of whitespace alone fails as naming no version, before anything is downloaded", () => {
	scene.writeNvmrc(" \t\n\n");
	scene.uninstallNvm();

	const run = scene.run(scene.repository, "tools/install-node.sh");

	assert.equal(run.code, 1);
	assert.equal(run.stderr, `\nFAILED: ${scene.nvmrc} names no version\n`);
	assert.deepEqual(scene.calls(), []);
});
