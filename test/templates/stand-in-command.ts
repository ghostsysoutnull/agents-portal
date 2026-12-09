import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import type { CountedPython } from "./counted-python.ts";
import { environment } from "./repositories.ts";

const STAND_IN = resolve(import.meta.dirname, "stand-in-command.py");

// One move as git gives it to the hook: the old id, the new id and the full name.
export type Move = readonly [string, string, string];

// What one run of the hook did: its exit code and all it wrote.
export type HookRun = { readonly code: number; readonly output: string };

// One command of git, stood in for, that moves branches one at a time while a
// test acts between the moves. It runs the hook after each move, as git does,
// and its process stands for git's command.
export class StandInCommand {
	readonly #child: ChildProcessWithoutNullStreams;
	readonly #runs: AsyncIterator<string>;
	readonly #closed: Promise<unknown>;

	private constructor(child: ChildProcessWithoutNullStreams) {
		this.#child = child;
		this.#runs = createInterface({ input: child.stdout })[
			Symbol.asyncIterator
		]();
		this.#closed = new Promise((done) => child.once("close", done));
	}

	// The command runs with python counted, and with the folder firstOnPath,
	// when there is one, before it on the PATH.
	static start(
		clone: string,
		python: CountedPython,
		firstOnPath?: string,
	): StandInCommand {
		const hook = join(clone, ".git", "hooks", "reference-transaction");
		const counted = python.searchPath();
		const path =
			firstOnPath === undefined ? counted : `${firstOnPath}:${counted}`;
		const child = spawn(python.real, [STAND_IN, hook], {
			cwd: clone,
			env: environment({ PATH: path }),
		});
		return new StandInCommand(child);
	}

	// The id of git's command, as the hook hands it to note.
	processId(): number {
		const { pid } = this.#child;
		if (pid === undefined) {
			throw new Error("the stand-in for git's command did not start.");
		}
		return pid;
	}

	// Moves a branch, as git gives the line, and runs the hook for it.
	async move(old: string, next: string, name: string): Promise<HookRun> {
		return this.change([[old, next, name]]);
	}

	// Makes several moves in one change, and runs the hook once with a line
	// for each, as git does.
	async change(moves: readonly Move[]): Promise<HookRun> {
		this.#child.stdin.write(`${JSON.stringify(moves)}\n`);
		const run = await this.#runs.next();
		if (run.done === true) {
			throw new Error("the stand-in for git's command ended before its move.");
		}
		return JSON.parse(run.value);
	}

	// Ends the command, as git's ends once its moves are made. Ending it
	// again does nothing more.
	async end(): Promise<void> {
		this.#child.stdin.end();
		await this.#closed;
	}
}
