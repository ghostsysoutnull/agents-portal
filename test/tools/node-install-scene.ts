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
import type { Run } from "./service-scene.ts";

const SCRIPT = resolve(import.meta.dirname, "../../tools/install-node.sh");

// A stand-in for nvm, as nvm.sh defines it: it notes each call in the file
// calls, and an install puts a stand-in node and npm under $NVM_DIR on PATH.
// Like nvm.sh with no Node installed, loading it in a folder with an .nvmrc,
// or under one, returns 3, unless it is loaded with --no-use: tried with nvm
// 0.41.0, which looks for .nvmrc up from the current folder.
const NVM = `nvm() {
	echo "nvm $*" >>"$STAND_IN/calls"
	if [ "$1" = install ]; then PATH="$NVM_DIR/stand-in/bin:$PATH"; fi
}
if [ "$1" != --no-use ]; then
	folder="$PWD"
	while [ -n "$folder" ]; do
		if [ -f "$folder/.nvmrc" ]; then return 3; fi
		folder="\${folder%/*}"
	done
fi
`;

// The node and npm nvm installs, which answer the script's checks.
const INSTALLED: Readonly<Record<string, string>> = {
	node: '[ "$1" != --version ] || echo v0.0.0-stand-in',
	npm: "echo 0.0.0-stand-in",
};

// Notes that it was called, and downloads nothing.
const CURL = 'echo "curl $*" >>"$STAND_IN/calls"\nexit 1';

// A repository of its own in the system's temporary folder, holding a copy of
// tools/install-node.sh, with a home folder, nvm and curl of its own.
export class NodeInstallScene {
	readonly #folder = mkdtempSync(join(tmpdir(), "install-node-"));
	readonly repository = join(this.#folder, "repository");
	readonly nvmrc = join(this.repository, ".nvmrc");
	readonly elsewhere = join(this.#folder, "elsewhere");
	readonly #home = join(this.#folder, "home");
	readonly #standIn = join(this.#folder, "stand-in");
	readonly #nvmDir = join(this.#home, ".nvm");

	constructor() {
		mkdirSync(this.elsewhere);
		mkdirSync(join(this.repository, "tools"), { recursive: true });
		copyFileSync(SCRIPT, join(this.repository, "tools/install-node.sh"));
		this.#writeProgram(join(this.#standIn, "bin/curl"), CURL);
		for (const [name, body] of Object.entries(INSTALLED)) {
			this.#writeProgram(join(this.#nvmDir, "stand-in/bin", name), body);
		}
		this.#write(join(this.#nvmDir, "nvm.sh"), NVM);
	}

	remove(): void {
		rmSync(this.#folder, { recursive: true, force: true });
	}

	writeNvmrc(text: string, folder = this.repository): void {
		this.#write(join(folder, ".nvmrc"), text);
	}

	removeNvmrc(): void {
		rmSync(this.nvmrc);
	}

	// With no nvm.sh the script would download nvm's installer next.
	uninstallNvm(): void {
		rmSync(join(this.#nvmDir, "nvm.sh"));
	}

	// Runs the script from a folder, by the path given to bash there.
	run(cwd: string, scriptPath: string): Run {
		const ran = spawnSync("bash", [scriptPath], {
			cwd,
			env: this.#environment(),
			encoding: "utf8",
		});
		return { code: ran.status, stdout: ran.stdout, stderr: ran.stderr };
	}

	// What the stand-ins were asked, one line each.
	calls(): string[] {
		const file = join(this.#standIn, "calls");
		return existsSync(file)
			? readFileSync(file, "utf8").trimEnd().split("\n")
			: [];
	}

	#environment(): NodeJS.ProcessEnv {
		return {
			...process.env,
			HOME: this.#home,
			NVM_DIR: this.#nvmDir,
			TMPDIR: this.#folder,
			PATH: `${join(this.#standIn, "bin")}:${process.env.PATH}`,
			STAND_IN: this.#standIn,
		};
	}

	#writeProgram(path: string, body: string): void {
		this.#write(path, `#!/usr/bin/env bash\n${body}\n`);
		chmodSync(path, 0o755);
	}

	#write(path: string, text: string): void {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, text);
	}
}
