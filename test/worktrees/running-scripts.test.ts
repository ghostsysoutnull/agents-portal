import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { RunningScripts } from "../../src/worktrees/running-scripts.ts";
import { TEST_STOP_GRACE } from "./stand-ins.ts";

// A program in a process group of its own, which ignores SIGTERM when told.
function groupLeader(ignoresTerm: boolean) {
	const trap = ignoresTerm ? "trap '' TERM; " : "";
	return spawn("sh", ["-c", `${trap}sleep 30 & wait`], {
		detached: true,
		stdio: "ignore",
	});
}

function isGroupThere(group: number): boolean {
	try {
		process.kill(-group, 0);
		return true;
	} catch {
		return false;
	}
}

test("with no script running, stopping them all is done at once", async () => {
	const startedAt = performance.now();

	await new RunningScripts(TEST_STOP_GRACE).stopAll();

	assert.ok(
		performance.now() - startedAt < TEST_STOP_GRACE.total("milliseconds"),
	);
});

test("stopping them all ends every group kept, and is done once each has ended", async () => {
	const runningScripts = new RunningScripts(TEST_STOP_GRACE);
	const groups = [groupLeader(false), groupLeader(true)].map(
		({ pid }) => pid ?? 0,
	);
	for (const group of groups) {
		runningScripts.track(group);
	}

	await runningScripts.stopAll();

	assert.deepEqual(groups.map(isGroupThere), [false, false]);
});

test("a group that was forgotten is not stopped", async (t) => {
	const runningScripts = new RunningScripts(TEST_STOP_GRACE);
	const leader = groupLeader(false);
	const group = leader.pid ?? 0;
	t.after(() => process.kill(-group, "SIGKILL"));
	runningScripts.forget(runningScripts.track(group));

	await runningScripts.stopAll();

	assert.equal(isGroupThere(group), true);
});
