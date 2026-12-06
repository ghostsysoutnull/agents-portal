import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { TestContext } from "node:test";
import {
	type Command,
	type Extra,
	type Run,
	runCommand,
	writeRegistration,
} from "./repositories.ts";
import type { Answering, Reply } from "./stand-in-portal.ts";

export const WAIT_SCRIPT_TEMPLATE = resolve(
	import.meta.dirname,
	"../../templates/skills/lead/wait-for-answer.py",
);

// Where setting up a repository lays the script, from the repository's top.
const SCRIPT_IN_REPOSITORY = ".claude/skills/lead/wait-for-answer.py";

export const SHORT_RETRY_MS = 200;
export const SHORT_TIMEOUT_MS = 1000;
const MS_IN_A_SECOND = 1000;

const SHORT_WAITS: Extra = {
	WAIT_SCRIPT_RETRY_SECONDS: String(SHORT_RETRY_MS / MS_IN_A_SECOND),
	WAIT_SCRIPT_TIMEOUT_SECONDS: String(SHORT_TIMEOUT_MS / MS_IN_A_SECOND),
};

// Long past every wait of a test: a script that runs longer hangs, and is
// stopped.
const LONGEST_RUN_MS = 15_000;

// What a run of the script has beyond the test's own environment and the
// short waits, the longest it may run, and an interrupt.
export type ScriptRun = Omit<Command, "cwd" | "command">;

// A repository of the test's own in the system's temporary folder, with the
// waiting script three folders below its top, as setting up a repository
// lays it. It is removed after the test.
export class WaitScriptRepository {
	readonly top: string;

	private constructor() {
		this.top = mkdtempSync(join(tmpdir(), "wait-script-"));
		const script = join(this.top, SCRIPT_IN_REPOSITORY);
		mkdirSync(dirname(script), { recursive: true });
		copyFileSync(WAIT_SCRIPT_TEMPLATE, script);
	}

	static make(context: TestContext): WaitScriptRepository {
		const repository = new WaitScriptRepository();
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

	// Runs the script from the top of the repository, as the /lead skill
	// says, with its waits short unless the run sets them.
	async run(
		args: readonly string[],
		{ extra = {}, longestMs = LONGEST_RUN_MS, interrupt }: ScriptRun = {},
	): Promise<Run> {
		return runCommand({
			cwd: this.top,
			command: ["python3", SCRIPT_IN_REPOSITORY, ...args],
			extra: { ...SHORT_WAITS, ...extra },
			longestMs,
			interrupt,
		});
	}
}

// Answers the calls with the replies in their order, and the last one again
// to every call after.
export function inTurn(...replies: Reply[]): Answering {
	let calls = 0;
	return () => {
		const reply = replies[Math.min(calls, replies.length - 1)] ?? "never";
		calls += 1;
		return reply;
	};
}
