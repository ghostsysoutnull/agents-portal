import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { RunningScripts } from "../../src/worktrees/running-scripts.ts";
import {
	ScriptRunner,
	type ScriptRunning,
} from "../../src/worktrees/script-runner.ts";
import { WorktreeScript } from "../../src/worktrees/worktree-script.ts";

// The stand-ins for the worktree script, each a Python script of this folder.
export type StandIn = "sleeper" | "environment" | "failure" | "stubborn";

// How long a test's group has after SIGTERM before SIGKILL, in place of the
// portal's 5 seconds.
export const TEST_STOP_GRACE = Temporal.Duration.from({ milliseconds: 300 });

export const STAND_IN_ENVIRONMENT = {
	HOME: "/home/me",
	USER: "me",
	LANG: "C.UTF-8",
	PATH: "/usr/local/bin:/usr/bin:/bin",
};

export function standInPath(standIn: StandIn): string {
	return resolve(import.meta.dirname, `stand-in-${standIn}.py`);
}

// A runner of the stand-in, with the limit given in milliseconds, whose
// scripts are kept in the running scripts given.
export function standInRunner(
	standIn: StandIn,
	limitMs: number,
	runningScripts = new RunningScripts(TEST_STOP_GRACE),
): ScriptRunner {
	return new ScriptRunner({
		script: standInPath(standIn),
		limit: Temporal.Duration.from({ milliseconds: limitMs }),
		environment: STAND_IN_ENVIRONMENT,
		runningScripts,
	});
}

// The worktree script whose list and changes the one runner runs.
export function worktreeScriptRunBy(runner: ScriptRunning): WorktreeScript {
	return new WorktreeScript({ list: runner, change: runner });
}

const POLL_MS = 20;
const LONGEST_WAIT_MS = 5_000;

// Whether the program the sleeper started in the folder is gone within a few
// seconds, as one stopped with its group is.
export async function isSleeperGoneSoon(folder: string): Promise<boolean> {
	const sleeper = numberIn(folder, "sleeper-pid");
	return isGoneSoon(() => isRunning(sleeper));
}

// Whether a program of the sleeper's process group is left now.
export function isGroupThere(folder: string): boolean {
	return isRunning(-numberIn(folder, "group-id"));
}

// Done once the sleeper has written both of its files.
export async function sleeperStarted(folder: string): Promise<void> {
	const deadline = performance.now() + LONGEST_WAIT_MS;
	while (!existsSync(join(folder, "sleeper-pid"))) {
		assert.ok(performance.now() < deadline, "the sleeper started");
		await sleep(POLL_MS);
	}
}

function numberIn(folder: string, file: string): number {
	const number = Number(readFileSync(join(folder, file), "utf8"));
	assert.ok(number > 1, `${file} holds a process's id`);
	return number;
}

async function isGoneSoon(isThere: () => boolean): Promise<boolean> {
	const deadline = performance.now() + LONGEST_WAIT_MS;
	while (isThere()) {
		if (performance.now() > deadline) {
			return false;
		}
		await sleep(POLL_MS);
	}
	return true;
}

// For a process, or with a minus for a process group.
function isRunning(processId: number): boolean {
	try {
		process.kill(processId, 0);
		return true;
	} catch {
		return false;
	}
}
