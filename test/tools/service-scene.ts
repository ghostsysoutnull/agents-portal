import { spawnSync } from "node:child_process";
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

const THIS_FOLDER = resolve(import.meta.dirname, "../..");
// The files of this repository that the scene's repository holds as they are
// here.
const COPIED = [
	"tools/portal-places.sh",
	"tools/portal-service.sh",
	"tools/start-portal.sh",
	"tools/telegram.sh",
	"templates/worktree-script.py",
	".agents-portal/worktree-steps.sh",
];

// The port the scene's .mcp.json names: never the real portal's, and one where
// nothing listens, so that the worktree script's install there finds no portal.
export const REGISTERED_PORT = "9";

const REGISTRATION = `${JSON.stringify(
	{
		mcpServers: {
			"agents-portal": {
				type: "http",
				url: `http://127.0.0.1:${REGISTERED_PORT}/mcp/AP`,
			},
		},
	},
	null,
	"\t",
)}\n`;

// The worktree script's line when it finds no portal at the address.
export const NOT_ANSWERED =
	"Installed. The portal did not answer: run install again when it runs.";

// What a script did: its exit code and what it wrote.
export type Run = {
	readonly code: number | null;
	readonly stdout: string;
	readonly stderr: string;
};

export type Extra = Readonly<Record<string, string>>;

// What a script runs with beyond the scene's environment, and where.
export type RunOptions = { readonly extra?: Extra; readonly cwd?: string };

// Settings of the test's own environment that would reach into the real
// portal, or change what git does.
const LEFT_OUT = [
	"DATABASE_FILE",
	"PORT",
	"PORTAL_SERVICE",
	"SILENCE_LIMIT_MINUTES",
	"XDG_DATA_HOME",
];

const GIT_SHUT_OUT: Extra = {
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_AUTHOR_NAME: "Ada Lovelace",
	GIT_AUTHOR_EMAIL: "ada@example.com",
	GIT_COMMITTER_NAME: "Ada Lovelace",
	GIT_COMMITTER_EMAIL: "ada@example.com",
};

// The worktree script's wait for the portal, in seconds.
const SCRIPT_WAIT: Extra = { PORTAL_SCRIPT_TIMEOUT: "1" };

// systemd, curl, npm, node, nvm and sleep are stood in for by scripts of the
// scene, which note what they were asked in the file calls; curl notes the
// address alone. The service is active while the file active is there, failed
// while the file failed is, and inactive else; it fails on a commit listed in
// the file broken. The active service answers on the port of its unit, which
// the file active holds; every port is taken while the file port-taken is
// there.
const STAND_INS: Readonly<Record<string, string>> = {
	systemctl: `
shift
echo "systemctl $*" >>"$STAND_IN/calls"
while [[ "$1" == -* ]]; do shift; done
case "$1" in
show-environment) [ ! -e "$STAND_IN/no-systemd" ] ;;
is-active)
	state=inactive
	[ ! -e "$STAND_IN/failed" ] || state=failed
	[ ! -e "$STAND_IN/active" ] || state=active
	[[ " $* " == *" --quiet "* ]] || echo "$state"
	[ "$state" = active ]
	;;
start | restart)
	unit="$HOME/.config/systemd/user/\${@: -1}.service"
	folder="$(sed -n 's/^WorkingDirectory=//p' "$unit")"
	port="$(sed -n 's/^Environment=PORT=//p' "$unit")"
	rm -f "$STAND_IN/active" "$STAND_IN/failed"
	if grep -qx "$(git -C "$folder" rev-parse HEAD)" "$STAND_IN/broken" 2>/dev/null; then
		touch "$STAND_IN/failed"
	else
		echo "\${port:-4270}" >"$STAND_IN/active"
	fi
	;;
reset-failed) rm -f "$STAND_IN/failed" ;;
stop) rm -f "$STAND_IN/active" "$STAND_IN/failed" ;;
disable) [[ " $* " != *" --now "* ]] || rm -f "$STAND_IN/active" "$STAND_IN/failed" ;;
status) echo "stand-in: the service's last lines" ;;
esac`,
	curl: `
address="\${@: -1}"
echo "curl $address" >>"$STAND_IN/calls"
if [ -e "$STAND_IN/port-taken" ] ||
	{ [ -e "$STAND_IN/active" ] && [[ "$address" == *":$(cat "$STAND_IN/active")/"* ]]; }; then
	[[ " $* " != *" --write-out "* ]] || printf 200
	exit 0
fi
[[ " $* " != *" --write-out "* ]] || printf 000
exit 7`,
	npm: `
echo "npm $1 in $PWD" >>"$STAND_IN/calls"
case "$1" in
ci)
	[ ! -e "$STAND_IN/npm-fails" ] || exit 1
	rm -rf node_modules
	mkdir node_modules
	;;
start) echo "the portal of $PWD on $DATABASE_FILE" ;;
esac`,
	node: `echo "node $* in $PWD on $DATABASE_FILE"`,
	sleep: "exit 0",
};

// A repository of its own in the system's temporary folder: a bare origin,
// the main folder cloned from it with the scripts of tools/, the worktree
// script and this build's steps for a worktree as they are here, and a home
// folder of its own.
export class ServiceScene {
	readonly folder = mkdtempSync(join(tmpdir(), "portal-service-"));
	readonly origin = join(this.folder, "origin.git");
	readonly main = join(this.folder, "agents-portal");
	readonly serviceFolder = join(this.folder, "agents-portal-service");
	readonly home = join(this.folder, "home");
	readonly recordFolder = join(this.home, ".local/share/agents-portal");
	readonly realRecord = join(this.recordFolder, "portal.sqlite");
	readonly oldRecordFolder = join(this.main, "data");
	readonly unitFile = join(
		this.home,
		".config/systemd/user/agents-portal.service",
	);
	readonly #standIn = join(this.folder, "stand-in");

	constructor() {
		mkdirSync(this.home);
		this.#makeStandIns();
		this.#git(
			this.folder,
			"init",
			"--quiet",
			"--bare",
			"--initial-branch=main",
			this.origin,
		);
		this.#git(this.folder, "clone", "--quiet", this.origin, this.main);
		for (const path of COPIED) {
			mkdirSync(dirname(join(this.main, path)), { recursive: true });
			copyFileSync(join(THIS_FOLDER, path), join(this.main, path));
		}
		this.commit("The portal", {
			".gitignore": "node_modules/\ndata/\n",
			".mcp.json": REGISTRATION,
			".nvmrc": "26\n",
			"package.json": "{}\n",
			"package-lock.json": '{ "lockfileVersion": 3 }\n',
			"src/main.ts": "// The portal.\n",
		});
	}

	remove(): void {
		rmSync(this.folder, { recursive: true, force: true });
	}

	// Writes the files in the main folder, commits them and pushes the commit.
	commit(message: string, files: Readonly<Record<string, string>>): string {
		for (const [path, text] of Object.entries(files)) {
			this.write(join(this.main, path), text);
		}
		this.#git(this.main, "add", "--all");
		this.#git(this.main, "commit", "--quiet", "--message", message);
		this.#git(this.main, "push", "--quiet", "origin", "HEAD:main");
		return this.git(this.main, "rev-parse", "HEAD");
	}

	write(path: string, text: string): void {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, text);
	}

	read(path: string): string {
		return readFileSync(path, "utf8");
	}

	git(cwd: string, ...args: string[]): string {
		return this.#git(cwd, ...args).trim();
	}

	// Runs a script of tools/ in a folder, the main one unless said.
	run(
		script: string,
		args: readonly string[],
		{ extra = {}, cwd = this.main }: RunOptions = {},
	): Run {
		return this.#bash([join(cwd, "tools", script), ...args], { extra, cwd });
	}

	// Runs this build's steps for a worktree in a folder, as the worktree
	// script does.
	runSteps(cwd: string, extra: Extra = {}): Run {
		return this.#bash([".agents-portal/worktree-steps.sh"], { extra, cwd });
	}

	// Runs one function of a script of tools/, which the script holds back
	// from running its command when it is sourced.
	runFunction(script: string, name: string, args: readonly string[]): Run {
		return this.#bash(["-c", `. tools/${script}; "$@"`, script, name, ...args]);
	}

	environment(extra: Extra = {}): NodeJS.ProcessEnv {
		const env: NodeJS.ProcessEnv = { ...process.env };
		for (const name of LEFT_OUT) {
			delete env[name];
		}
		return {
			...env,
			...GIT_SHUT_OUT,
			...SCRIPT_WAIT,
			HOME: this.home,
			PATH: `${join(this.#standIn, "bin")}:${process.env.PATH}`,
			NVM_DIR: join(this.#standIn, "nvm"),
			STAND_IN: this.#standIn,
			...extra,
		};
	}

	makeServiceFolder(): void {
		this.#git(
			this.main,
			"worktree",
			"add",
			"--quiet",
			"--detach",
			this.serviceFolder,
			"origin/main",
		);
	}

	// What the stand-ins were asked, one line each, since the last forgetting.
	calls(): string[] {
		const file = join(this.#standIn, "calls");
		return existsSync(file) ? this.read(file).trimEnd().split("\n") : [];
	}

	forgetCalls(): void {
		rmSync(join(this.#standIn, "calls"), { force: true });
	}

	isActive(): boolean {
		return existsSync(join(this.#standIn, "active"));
	}

	stopService(): void {
		rmSync(join(this.#standIn, "active"), { force: true });
		rmSync(join(this.#standIn, "failed"), { force: true });
	}

	// The commit the portal last answered on, as update and install keep it.
	answeredCommit(): string {
		return this.read(
			join(this.main, ".git/portal-service/agents-portal.answered"),
		).trim();
	}

	// Leaves the service's folder at a commit without update, as an update
	// stopped part way does.
	moveServiceFolder(commit: string): void {
		this.git(this.serviceFolder, "checkout", "--quiet", "--detach", commit);
	}

	forgetInstalledDependencies(): void {
		rmSync(join(this.serviceFolder, "node_modules/.lock-installed"), {
			force: true,
		});
	}

	takePort(): void {
		this.write(join(this.#standIn, "port-taken"), "");
	}

	takeSystemdAway(): void {
		this.write(join(this.#standIn, "no-systemd"), "");
	}

	breakNpm(): void {
		this.write(join(this.#standIn, "npm-fails"), "");
	}

	mendNpm(): void {
		rmSync(join(this.#standIn, "npm-fails"), { force: true });
	}

	// python3 is stood in for by a script with this body.
	standInPython(body: string): void {
		const path = join(this.#standIn, "bin/python3");
		writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
		chmodSync(path, 0o755);
	}

	// The portal does not come up on these commits.
	breakCommits(...commits: string[]): void {
		this.write(join(this.#standIn, "broken"), `${commits.join("\n")}\n`);
	}

	// A rebase that stops at once, with nothing changed: HEAD has no branch
	// then.
	stopRebaseAtBreak(folder: string): void {
		this.git(
			folder,
			"-c",
			"sequence.editor=sed -i 1ibreak",
			"rebase",
			"--quiet",
			"--interactive",
			"HEAD",
		);
	}

	headOfServiceFolder(): string {
		return this.git(this.serviceFolder, "rev-parse", "HEAD");
	}

	#makeStandIns(): void {
		const bin = join(this.#standIn, "bin");
		mkdirSync(bin, { recursive: true });
		for (const [name, body] of Object.entries(STAND_INS)) {
			const path = join(bin, name);
			writeFileSync(path, `#!/usr/bin/env bash\n${body.trim()}\n`);
			chmodSync(path, 0o755);
		}
		this.write(join(this.#standIn, "nvm/nvm.sh"), "nvm() { return 0; }\n");
	}

	#bash(
		args: readonly string[],
		{ extra = {}, cwd = this.main }: RunOptions = {},
	): Run {
		const ran = spawnSync("bash", args, {
			cwd,
			env: this.environment(extra),
			encoding: "utf8",
		});
		return { code: ran.status, stdout: ran.stdout, stderr: ran.stderr };
	}

	#git(cwd: string, ...args: string[]): string {
		const ran = spawnSync("git", args, {
			cwd,
			env: this.environment(),
			encoding: "utf8",
		});
		if (ran.status !== 0) {
			throw new Error(`git ${args.join(" ")} failed: ${ran.stderr}`);
		}
		return ran.stdout;
	}
}
