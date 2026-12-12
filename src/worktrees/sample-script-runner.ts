import type { ScriptEnd, ScriptRunning } from "./script-runner.ts";
import type {
	ListedWorktree,
	Listing,
	WorktreeBroughtUpToDate,
	WorktreeMade,
	WorktreeRemoved,
} from "./worktree-script.ts";

const MAIN_BRANCH = "main";

// The commits as the script gives them: their first seven characters.
const HEAD_BEFORE = "4f2a9c1";
const HEAD_AFTER = "9b3e7d2";

const MAIN_FOLDER_REFUSAL = "The main folder is not changed.";

type Answering = (folder: string, name: string) => object;

// The worktree script of the sample portal: it touches no folder and no git,
// and answers as the script does with --json, in any folder, for a clone
// with the main branch main and the worktrees it was asked to make.
export class SampleScriptRunner implements ScriptRunning {
	readonly #names = new Set<string>();
	readonly #commands: Readonly<Record<string, Answering>> = {
		list: (folder) => this.#list(folder),
		make: (folder, name) => this.#make(folder, name),
		"bring-up-to-date": (folder, name) => broughtUpToDate(folder, name),
		remove: (_folder, name) => this.#remove(name),
	};

	async run(folder: string, args: readonly string[]): Promise<ScriptEnd> {
		const [command = "", name = ""] = args;
		const answering = this.#commands[command];
		if (answering === undefined) {
			return { kind: "ended", code: 2, output: "", errorOutput: command };
		}
		const output = JSON.stringify(answering(folder, name));
		return { kind: "ended", code: 0, output, errorOutput: "" };
	}

	#list(folder: string): Listing {
		return {
			clone: {
				folder,
				mainBranch: MAIN_BRANCH,
				lastFetch: null,
				changing: false,
			},
			worktrees: [
				mainWorktreeOf(folder),
				...[...this.#names].map((name) => worktreeOf(folder, name)),
			],
		};
	}

	#make(folder: string, name: string): WorktreeMade {
		this.#names.add(name);
		return { worktree: worktreeOf(folder, name), steps: "none" };
	}

	#remove(name: string): WorktreeRemoved {
		this.#names.delete(name);
		return { removed: { name, branch: name, head: HEAD_AFTER } };
	}
}

function broughtUpToDate(
	folder: string,
	name: string,
): WorktreeBroughtUpToDate {
	const worktree = { ...worktreeOf(folder, name), head: HEAD_AFTER };
	return { worktree, steps: "none", from: HEAD_BEFORE, to: HEAD_AFTER };
}

function mainWorktreeOf(folder: string): ListedWorktree {
	return {
		...worktreeOf(folder, MAIN_BRANCH),
		folder,
		name: null,
		main: true,
		upToDateRefusal: MAIN_FOLDER_REFUSAL,
		removeRefusal: MAIN_FOLDER_REFUSAL,
	};
}

// A worktree beside the main folder, on its branch of its name, up to date,
// with nothing to lose.
function worktreeOf(
	folder: string,
	name: string,
): ListedWorktree & WorktreeMade["worktree"] {
	return {
		folder: `${folder}-${name}`,
		name,
		main: false,
		gone: false,
		branch: name,
		head: HEAD_BEFORE,
		behind: 0,
		notPushed: 0,
		notCommitted: 0,
		ignored: [],
		ignoredCount: 0,
		upToDateRefusal: null,
		removeRefusal: null,
	};
}
