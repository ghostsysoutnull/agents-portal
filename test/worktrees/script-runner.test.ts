import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { RunningScripts } from "../../src/worktrees/running-scripts.ts";
import {
	isGroupThere,
	isSleeperGoneSoon,
	STAND_IN_ENVIRONMENT,
	sleeperStarted,
	standInRunner,
	TEST_STOP_GRACE,
} from "./stand-ins.ts";

const LONG_LIMIT_MS = 10_000;
const SHORT_LIMIT_MS = 300;
const LONGEST_WAIT_MS = 5_000;

function scratchFolder(t: TestContext): string {
	const folder = mkdtempSync(join(tmpdir(), "script-runner-"));
	t.after(() => rmSync(folder, { recursive: true, force: true }));
	return folder;
}

test("a script that ends on its own is answered with its exit code and what it wrote", async (t) => {
	const runner = standInRunner("failure", LONG_LIMIT_MS);

	const end = await runner.run(scratchFolder(t), ["list", "--json"]);

	assert.deepEqual(end, {
		kind: "ended",
		code: 3,
		output: "not JSON\n",
		errorOutput: "a first line\nthe last line\n",
	});
});

test("the script gets the environment given, and nothing else", async (t) => {
	const runner = standInRunner("environment", LONG_LIMIT_MS);

	const end = await runner.run(scratchFolder(t), []);

	assert.equal(end.kind, "ended");
	assert.deepEqual(
		end.kind === "ended" ? JSON.parse(end.output) : undefined,
		STAND_IN_ENVIRONMENT,
	);
});

test("a script still running at its limit is stopped, with every program it started", async (t) => {
	const folder = scratchFolder(t);
	const runner = standInRunner("sleeper", SHORT_LIMIT_MS);
	const startedAt = performance.now();

	const end = await runner.run(folder, []);

	assert.deepEqual(end.kind, "stopped");
	assert.equal(
		end.kind === "stopped" ? end.limit.toString() : undefined,
		"PT0.3S",
	);
	assert.ok(performance.now() - startedAt < LONGEST_WAIT_MS);
	assert.ok(await isSleeperGoneSoon(folder), "its own program is stopped");
});

test("a script that cannot start in a folder that is not there ends with the reason as its last line", async () => {
	const runner = standInRunner("failure", LONG_LIMIT_MS);

	const end = await runner.run("/no/such/folder", []);

	assert.equal(end.kind, "ended");
	assert.match(
		end.kind === "ended" ? end.errorOutput : "",
		/spawn python3 ENOENT\n$/,
	);
});

test("a script stopped at its limit is answered only once its whole group has ended", async (t) => {
	const folder = scratchFolder(t);
	const runner = standInRunner("sleeper", SHORT_LIMIT_MS);

	await runner.run(folder, []);

	assert.equal(isGroupThere(folder), false);
});

test("a group that SIGTERM does not end gets SIGKILL after the grace, and is answered once it has ended", async (t) => {
	const folder = scratchFolder(t);
	const runner = standInRunner("stubborn", SHORT_LIMIT_MS);
	const startedAt = performance.now();

	const end = await runner.run(folder, []);

	const graceMs = TEST_STOP_GRACE.total("milliseconds");
	assert.equal(end.kind, "stopped");
	assert.ok(performance.now() - startedAt >= SHORT_LIMIT_MS + graceMs);
	assert.equal(isGroupThere(folder), false);
});

test("a script the portal stops while it runs is refused as the portal stopping, once its group has ended", async (t) => {
	const folder = scratchFolder(t);
	const runningScripts = new RunningScripts(TEST_STOP_GRACE);
	const runner = standInRunner("sleeper", LONG_LIMIT_MS, runningScripts);
	const run = runner.run(folder, []);
	await sleeperStarted(folder);

	const stopped = runningScripts.stopAll();

	await assert.rejects(run, { message: "The portal is stopping." });
	assert.equal(isGroupThere(folder), false);
	await stopped;
});

test("once the portal is stopping, no script starts", async (t) => {
	const folder = scratchFolder(t);
	const runningScripts = new RunningScripts(TEST_STOP_GRACE);
	const runner = standInRunner("sleeper", LONG_LIMIT_MS, runningScripts);
	await runningScripts.stopAll();

	await assert.rejects(runner.run(folder, []), {
		message: "The portal is stopping.",
	});
	assert.equal(existsSync(join(folder, "group-id")), false);
});
