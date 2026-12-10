import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const SCRIPT = resolve(
	import.meta.dirname,
	"../../templates/repository-script.py",
);

// What a command did: its exit code and what it wrote.
export type Run = {
	readonly code: number | null;
	readonly stdout: string;
	readonly stderr: string;
};

// What a command runs with beyond the test's own environment.
export type Extra = Readonly<Record<string, string>>;

// Git runs with the user's and the system's configuration shut out, their
// file of ignored paths among them, and the script with a short limit and no
// further try, so that a stray send never outlasts a test. A test of trying
// again sets its own waits.
const SHUT_OUT: Extra = {
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
	XDG_CONFIG_HOME: "/nonexistent",
	GIT_AUTHOR_NAME: "Ada Lovelace",
	GIT_AUTHOR_EMAIL: "ada@example.com",
	GIT_COMMITTER_NAME: "Ada Lovelace",
	GIT_COMMITTER_EMAIL: "ada@example.com",
	PORTAL_SCRIPT_TIMEOUT: "5",
	PORTAL_SCRIPT_WAITS: "",
};

// A folder of the system's temporary folder that holds a test's bare remote,
// its clones and its files, and is removed after.
export class Repositories {
	readonly folder: string;

	constructor() {
		this.folder = mkdtempSync(join(tmpdir(), "repository-script-"));
	}

	remove(): void {
		rmSync(this.folder, { recursive: true, force: true });
	}

	path(...names: string[]): string {
		return join(this.folder, ...names);
	}

	// Runs git where a test says, and throws when it fails.
	async git(cwd: string, ...args: string[]): Promise<string> {
		return this.gitWith({}, cwd, ...args);
	}

	// Runs git with the test's own settings, which the hook's note and send get.
	async gitWith(extra: Extra, cwd: string, ...args: string[]): Promise<string> {
		const run = await this.run(cwd, ["git", ...args], extra);
		if (run.code !== 0) {
			throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`);
		}
		return run.stdout.trim();
	}

	// Runs the repository script of the templates.
	async script(cwd: string, command: string, extra: Extra = {}): Promise<Run> {
		return this.run(cwd, ["python3", SCRIPT, command], extra);
	}

	// Runs the script and waits for the sending to end, as the hook leaves it.
	async send(cwd: string, extra: Extra = {}): Promise<Run> {
		return this.script(cwd, "send", extra);
	}

	async run(cwd: string, command: string[], extra: Extra = {}): Promise<Run> {
		return runCommand({ cwd, command, extra });
	}

	// A bare remote with no commit, on main.
	async remote(): Promise<string> {
		const remote = this.path("remote.git");
		await this.git(this.folder, "init", "-q", "--bare", "-b", "main", remote);
		return remote;
	}

	// A clone of the remote, registered with the portal at this MCP url.
	async clone(name: string, mcpUrl: string): Promise<string> {
		const clone = this.path(name);
		await this.git(this.folder, "clone", "-q", this.path("remote.git"), clone);
		writeRegistration(clone, mcpUrl);
		return clone;
	}

	// A clone with no remote and no commit, registered with the portal.
	async emptyClone(name: string, mcpUrl: string): Promise<string> {
		const clone = this.path(name);
		await this.git(this.folder, "init", "-q", "-b", "main", clone);
		writeRegistration(clone, mcpUrl);
		return clone;
	}

	// A commit with no change, and its id.
	async commit(
		cwd: string,
		message: string,
		extra: Extra = {},
	): Promise<string> {
		await this.gitWith(
			extra,
			cwd,
			"commit",
			"-q",
			"--allow-empty",
			"-m",
			message,
		);
		return this.git(cwd, "rev-parse", "HEAD");
	}

	// A folder of the test's own, made at once.
	folderOf(name: string): string {
		const folder = this.path(name);
		mkdirSync(folder, { recursive: true });
		return folder;
	}
}

// A command a test runs, where, with what beyond the test's own environment,
// and the longest it may run before it is stopped, when there is one. When
// the interrupt is aborted, the command is sent SIGINT, as Ctrl-C sends it.
export type Command = {
	readonly cwd: string;
	readonly command: readonly string[];
	readonly extra?: Extra;
	readonly longestMs?: number;
	readonly interrupt?: AbortSignal;
};

export async function runCommand({
	cwd,
	command,
	extra = {},
	longestMs,
	interrupt,
}: Command): Promise<Run> {
	const [program = "", ...args] = command;
	const child = spawn(program, args, {
		cwd,
		env: environment(extra),
		timeout: longestMs,
	});
	interrupt?.addEventListener("abort", () => child.kill("SIGINT"));
	let stdout = "";
	let stderr = "";
	child.stdout.on("data", (chunk) => {
		stdout += chunk;
	});
	child.stderr.on("data", (chunk) => {
		stderr += chunk;
	});
	const code = await new Promise<number | null>((done) =>
		child.on("close", done),
	);
	return { code, stdout, stderr };
}

export function writeRegistration(clone: string, mcpUrl: string): void {
	const registration = {
		mcpServers: { "agents-portal": { type: "http", url: mcpUrl } },
	};
	writeFileSync(join(clone, ".mcp.json"), JSON.stringify(registration));
}

// The test's environment without what points git at a repository, such as
// GIT_DIR when the tests are run from a hook of this repository.
export function environment(extra: Extra): NodeJS.ProcessEnv {
	const kept = Object.entries(process.env).filter(
		([name]) =>
			!name.startsWith("GIT_") && !name.toLowerCase().endsWith("_proxy"),
	);
	return { ...Object.fromEntries(kept), ...SHUT_OUT, ...extra };
}
