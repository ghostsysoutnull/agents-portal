import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { ScriptRunner } from "../../src/worktrees/script-runner.ts";

// The stand-ins for the worktree script, each a Python script of this folder.
export type StandIn = "sleeper" | "environment" | "failure";

export const STAND_IN_ENVIRONMENT = {
	HOME: "/home/me",
	USER: "me",
	LANG: "C.UTF-8",
	PATH: "/usr/local/bin:/usr/bin:/bin",
};

export function standInPath(standIn: StandIn): string {
	return resolve(import.meta.dirname, `stand-in-${standIn}.py`);
}

// A runner of the stand-in, with the limit given in milliseconds.
export function standInRunner(standIn: StandIn, limitMs: number): ScriptRunner {
	return new ScriptRunner({
		script: standInPath(standIn),
		limit: Temporal.Duration.from({ milliseconds: limitMs }),
		environment: STAND_IN_ENVIRONMENT,
	});
}

const POLL_MS = 20;
const LONGEST_WAIT_MS = 5_000;

// Whether the program the sleeper started in the folder is gone within a few
// seconds, as one stopped with its group is.
export async function isSleeperGoneSoon(folder: string): Promise<boolean> {
	const sleeper = Number(readFileSync(join(folder, "sleeper-pid"), "utf8"));
	const deadline = performance.now() + LONGEST_WAIT_MS;
	while (isRunning(sleeper)) {
		if (performance.now() > deadline) {
			return false;
		}
		await sleep(POLL_MS);
	}
	return true;
}

function isRunning(processId: number): boolean {
	try {
		process.kill(processId, 0);
		return true;
	} catch {
		return false;
	}
}
