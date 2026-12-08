import {
	type ChildProcessWithoutNullStreams,
	execFileSync,
	spawn,
} from "node:child_process";
import {
	chmodSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import type { TestContext } from "node:test";
import {
	type Extra,
	type Run,
	runCommand,
	writeRegistration,
} from "./repositories.ts";

const TAB_TITLE_TEMPLATE = resolve(
	import.meta.dirname,
	"../../templates/skills/lead/tab-title.py",
);
const STAND_IN_PS = resolve(import.meta.dirname, "stand-in-ps.py");
const STAND_IN_TERMINAL = resolve(import.meta.dirname, "stand-in-terminal.py");
const PARTIAL_WRITE = resolve(import.meta.dirname, "partial-write.py");

// Where setting up a repository lays the script, from the repository's top.
const SCRIPT_IN_REPOSITORY = ".claude/skills/lead/tab-title.py";

// Python by its path: the script runs with no PATH but the folder of the
// stand-in ps, so that no test asks the real ps for the terminal it runs in,
// and no test sets the title of a real tab.
const PYTHON = execFileSync(
	"python3",
	["-c", "import sys; print(sys.executable)"],
	{ encoding: "utf8" },
).trim();

export const SHORT_PORTAL_TIMEOUT_MS = 1000;
export const SHORT_PS_TIMEOUT_MS = 500;
const MS_IN_A_SECOND = 1000;

const SHORT_WAITS: Extra = {
	TAB_TITLE_PORTAL_TIMEOUT_SECONDS: String(
		SHORT_PORTAL_TIMEOUT_MS / MS_IN_A_SECOND,
	),
	TAB_TITLE_PS_TIMEOUT_SECONDS: String(SHORT_PS_TIMEOUT_MS / MS_IN_A_SECOND),
};

// Long past every wait of a test: a script that runs longer hangs, and is
// stopped.
const LONGEST_RUN_MS = 15_000;

// What the stand-in ps answers to a call: the text ps writes, or one of
// these. It fails every call after its answers.
export type PsAnswer = { readonly writes: string } | "fails" | "hangs";

// A call of the stand-in ps: its arguments, and the process that made it.
export type PsCall = {
	readonly args: readonly string[];
	readonly caller: number;
};

// The answer of ps for one process, laid out as ps lays it out.
export function psProcess(
	parent: number,
	terminal: string,
	name: string,
): PsAnswer {
	const columns = `${String(parent).padStart(7)} ${terminal.padEnd(8)} ${name}`;
	return { writes: `${columns}\n` };
}

// What a run of the script has: the answers of ps, what it has beyond the
// test's own environment and the short waits, and the longest it may run.
export type TabTitleRun = {
	readonly ps?: readonly PsAnswer[];
	readonly extra?: Extra;
	readonly longestMs?: number;
};

// A repository of the test's own in the system's temporary folder, with the
// script three folders below its top, as setting up a repository lays it,
// and a folder that holds the stand-in ps. It is removed after the test.
export class TabTitleRepository {
	readonly top: string;
	readonly #programs: string;

	private constructor() {
		this.top = mkdtempSync(join(tmpdir(), "tab-title-"));
		const script = join(this.top, SCRIPT_IN_REPOSITORY);
		mkdirSync(dirname(script), { recursive: true });
		copyFileSync(TAB_TITLE_TEMPLATE, script);
		this.#programs = join(this.top, "programs");
		mkdirSync(this.#programs);
		writeFileSync(
			this.#ps(),
			`#!/bin/sh\nexec '${PYTHON}' '${STAND_IN_PS}' "$@"\n`,
		);
		chmodSync(this.#ps(), 0o755);
	}

	static make(context: TestContext): TabTitleRepository {
		const repository = new TabTitleRepository();
		context.after(() =>
			rmSync(repository.top, { recursive: true, force: true }),
		);
		return repository;
	}

	// The registration of the portal's MCP server at this url.
	register(mcpUrl: string): void {
		writeRegistration(this.top, mcpUrl);
	}

	writeMcpFile(text: string): void {
		writeFileSync(this.mcpFile(), text);
	}

	mcpFile(): string {
		return join(this.top, ".mcp.json");
	}

	// Takes the stand-in ps away, so that no ps is found.
	removePs(): void {
		rmSync(this.#ps());
	}

	// Runs the script from the top of the repository, as the skills say,
	// with its waits short unless the run sets them.
	async run(args: readonly string[], run: TabTitleRun = {}): Promise<Run> {
		return this.#runPython([SCRIPT_IN_REPOSITORY, ...args], run);
	}

	// Runs the script as run does, with its write of the title cut to its
	// first bytes, as a terminal that is all but full takes it.
	async runWritingInPart(
		firstBytes: number,
		args: readonly string[],
		run: TabTitleRun = {},
	): Promise<Run> {
		const script = [SCRIPT_IN_REPOSITORY, String(firstBytes), ...args];
		return this.#runPython([PARTIAL_WRITE, ...script], run);
	}

	async #runPython(
		args: readonly string[],
		{ ps = [], extra = {}, longestMs = LONGEST_RUN_MS }: TabTitleRun,
	): Promise<Run> {
		writeFileSync(this.#file("ps-answers.json"), JSON.stringify(ps));
		return runCommand({
			cwd: this.top,
			command: [PYTHON, ...args],
			extra: {
				PATH: this.#programs,
				STAND_IN_PS_ANSWERS: this.#file("ps-answers.json"),
				STAND_IN_PS_CALLS: this.#file("ps-calls.jsonl"),
				...SHORT_WAITS,
				...extra,
			},
			longestMs,
		});
	}

	// The calls the stand-in ps was made, oldest first.
	psCalls(): PsCall[] {
		const calls = this.#file("ps-calls.jsonl");
		if (!existsSync(calls)) {
			return [];
		}
		return readFileSync(calls, "utf8")
			.split("\n")
			.filter((line) => line !== "")
			.map((line) => JSON.parse(line));
	}

	#ps(): string {
		return join(this.#programs, "ps");
	}

	#file(name: string): string {
		return join(this.top, name);
	}
}

// What the stand-in terminal is made: one that takes what is written, one
// with no permission to open it, or one that holds as much as it can.
export type TerminalKind = "open" | "locked" | "full";

// A real pty of the test's own, which a stand-in ps can name as a process's
// terminal. It is closed after the test.
export class StandInTerminal {
	// Its name as ps writes it, such as pts/6.
	readonly name: string;
	readonly #helper: ChildProcessWithoutNullStreams;
	readonly #lines: AsyncIterator<string>;

	private constructor(
		helper: ChildProcessWithoutNullStreams,
		lines: AsyncIterator<string>,
		name: string,
	) {
		this.#helper = helper;
		this.#lines = lines;
		this.name = name;
	}

	static async open(
		context: TestContext,
		kind: TerminalKind = "open",
	): Promise<StandInTerminal> {
		const helper = spawn(PYTHON, [STAND_IN_TERMINAL, kind]);
		context.after(() => helper.kill());
		const lines = createInterface({ input: helper.stdout })[
			Symbol.asyncIterator
		]();
		const { value: name } = await lines.next();
		if (typeof name !== "string") {
			throw new Error(`The stand-in terminal did not open (${kind}).`);
		}
		return new StandInTerminal(helper, lines, name);
	}

	device(): string {
		return `/dev/${this.name}`;
	}

	// The bytes the terminal was written since it opened.
	async bytesWritten(): Promise<Buffer> {
		this.#helper.stdin.write("\n");
		const { value: hex } = await this.#lines.next();
		return Buffer.from(typeof hex === "string" ? hex : "", "hex");
	}
}
