// A portal for the test of its stop, run as a process of its own: it stops
// on signals as the portal started for real does, and makes a clone known
// in the folder given, so that its list runs the stand-in given, which
// sleeps. With "none" no script runs. It writes "ready" once it is so.
//
// node test/stopping-portal.ts sleeper|stubborn|none GRACE_MS FOLDER

import { stopOnSignals } from "../src/stop-on-signals.ts";
import { RunningScripts } from "../src/worktrees/running-scripts.ts";
import { Portal } from "./api/portal.ts";
import {
	type StandIn,
	sleeperStarted,
	standInRunner,
	worktreeScriptRunBy,
} from "./worktrees/stand-ins.ts";

const LIMIT_MS = 60_000;
// Keeps the process alive, as the real portal's server does.
const KEEP_ALIVE_MS = 3_600_000;

const [standIn, graceMs, folder] = process.argv.slice(2);
const runningScripts = new RunningScripts(
	Temporal.Duration.from({ milliseconds: Number(graceMs) }),
);
stopOnSignals(runningScripts);
setInterval(() => undefined, KEEP_ALIVE_MS);
if (standIn !== "none" && folder !== undefined) {
	const runner = standInRunner(standIn as StandIn, LIMIT_MS, runningScripts);
	const portal = new Portal(undefined, {
		worktreeScript: worktreeScriptRunBy(runner),
	});
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	void portal.post("/projects/AP/clone", { folder });
	await sleeperStarted(folder);
}
console.log("ready");
