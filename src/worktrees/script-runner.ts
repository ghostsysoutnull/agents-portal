import { type ChildProcess, spawn } from "node:child_process";
import { text } from "node:stream/consumers";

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
};

const PYTHON = "python3";

// Runs a Python script with no input, and stops it at its limit with every
// program it started: the script leads a process group of its own, and the
// whole group is killed. The portal goes on answering while it runs.
export class ScriptRunner implements ScriptRunning {
	readonly #script: string;
	readonly #limit: Temporal.Duration;
	readonly #environment: Readonly<Record<string, string>>;

	constructor({ script, limit, environment }: ScriptRunnerSetup) {
		this.#script = script;
		this.#limit = limit;
		this.#environment = environment;
	}

	async run(folder: string, args: readonly string[]): Promise<ScriptEnd> {
		const child = spawn(PYTHON, [this.#script, ...args], {
			cwd: folder,
			env: { ...this.#environment },
			detached: true,
			stdio: ["ignore", "pipe", "pipe"],
		});
		const startFailure = failureToStart(child);
		const limitWatch = watchLimit(child, this.#limit);
		const [output, errorOutput, code] = await Promise.all([
			text(child.stdout),
			text(child.stderr),
			closed(child),
		]);
		if (limitWatch.isStopped()) {
			return { kind: "stopped", limit: this.#limit };
		}
		const errorLines = errorOutput + startFailure();
		return { kind: "ended", code, output, errorOutput: errorLines };
	}
}

// Whether a child was stopped at its limit: its whole group is killed then.
type LimitWatch = { isStopped(): boolean };

function watchLimit(child: ChildProcess, limit: Temporal.Duration): LimitWatch {
	let isStopped = false;
	const timer = setTimeout(() => {
		isStopped = true;
		killGroup(child);
	}, limit.total("milliseconds"));
	child.on("close", () => clearTimeout(timer));
	return { isStopped: () => isStopped };
}

// A child that could not start, as with a folder that is not there, emits an
// error and then closes: its message stands as the last line it wrote.
function failureToStart(child: ChildProcess): () => string {
	let message = "";
	child.on("error", (error) => {
		message = `${error.message}\n`;
	});
	return () => message;
}

function closed(child: ChildProcess): Promise<number | null> {
	return new Promise((resolve) => child.on("close", resolve));
}

// A group that has ended already is left as it is.
function killGroup(child: ChildProcess): void {
	if (child.pid === undefined) {
		return;
	}
	try {
		process.kill(-child.pid, "SIGKILL");
	} catch {
		// It ended between the limit and the kill.
	}
}
