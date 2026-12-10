import {
	type ChildProcess,
	type ChildProcessByStdio,
	spawn,
} from "node:child_process";
import type { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import type { RunningScripts } from "./running-scripts.ts";
import type { ScriptGroup } from "./script-group.ts";

// What a run of a script came to: it ended on its own, with its exit code and
// what it wrote, or it was stopped at its limit.
export type ScriptEnd =
	| {
			readonly kind: "ended";
			readonly code: number | null;
			readonly output: string;
			readonly errorOutput: string;
	  }
	| { readonly kind: "stopped"; readonly limit: Temporal.Duration };

type Ended = Extract<ScriptEnd, { kind: "ended" }>;

// A script run with no input, and its two outputs read.
type ScriptProcess = ChildProcessByStdio<null, Readable, Readable>;

// What runs a script for a caller, in a folder, with arguments.
export type ScriptRunning = {
	run(folder: string, args: readonly string[]): Promise<ScriptEnd>;
};

export type ScriptRunnerSetup = {
	// The script's whole path.
	readonly script: string;
	readonly limit: Temporal.Duration;
	// All the script gets: nothing of the portal's own environment is added.
	readonly environment: Readonly<Record<string, string>>;
	// Where the runner keeps the group of each script while it runs, for the
	// portal's stop.
	readonly runningScripts: RunningScripts;
};

const PYTHON = "python3";

// Runs a Python script with no input, and stops it at its limit with every
// program it started: the script leads a process group of its own, which is
// stopped whole, and the run is answered once the whole group has ended. The
// portal goes on answering while it runs.
export class ScriptRunner implements ScriptRunning {
	readonly #script: string;
	readonly #limit: Temporal.Duration;
	readonly #environment: Readonly<Record<string, string>>;
	readonly #runningScripts: RunningScripts;

	constructor({
		script,
		limit,
		environment,
		runningScripts,
	}: ScriptRunnerSetup) {
		this.#script = script;
		this.#limit = limit;
		this.#environment = environment;
		this.#runningScripts = runningScripts;
	}

	// A run the portal stopped is refused once its group has ended.
	async run(folder: string, args: readonly string[]): Promise<ScriptEnd> {
		this.#runningScripts.requireNotStopping();
		const child = spawn(PYTHON, [this.#script, ...args], {
			cwd: folder,
			env: { ...this.#environment },
			detached: true,
			stdio: ["ignore", "pipe", "pipe"],
		});
		if (child.pid === undefined) {
			return endedOf(child);
		}
		return this.#endWhileTracked(child, this.#runningScripts.track(child.pid));
	}

	async #endWhileTracked(
		child: ScriptProcess,
		group: ScriptGroup,
	): Promise<ScriptEnd> {
		try {
			return await this.#endOf(child, group);
		} finally {
			this.#runningScripts.forget(group);
		}
	}

	async #endOf(child: ScriptProcess, group: ScriptGroup): Promise<ScriptEnd> {
		stopAtLimit(child, group, this.#limit);
		const ended = await endedOf(child);
		const stopping = group.findStop();
		if (stopping === undefined) {
			return ended;
		}
		await stopping;
		this.#runningScripts.requireNotStopping();
		return { kind: "stopped", limit: this.#limit };
	}
}

// Stops the child's group when its limit comes before its end.
function stopAtLimit(
	child: ChildProcess,
	group: ScriptGroup,
	limit: Temporal.Duration,
): void {
	const timer = setTimeout(() => group.stop(), limit.total("milliseconds"));
	child.on("close", () => clearTimeout(timer));
}

// What the child wrote, and its exit code. A child that could not start, as
// with a folder that is not there, emits an error and then closes: its
// message stands as the last line it wrote.
async function endedOf(child: ScriptProcess): Promise<Ended> {
	let startFailure = "";
	child.on("error", (error) => {
		startFailure = `${error.message}\n`;
	});
	const [output, errorOutput, code] = await Promise.all([
		text(child.stdout),
		text(child.stderr),
		closed(child),
	]);
	return {
		kind: "ended",
		code,
		output,
		errorOutput: errorOutput + startFailure,
	};
}

function closed(child: ChildProcess): Promise<number | null> {
	return new Promise((resolve) => child.on("close", resolve));
}
