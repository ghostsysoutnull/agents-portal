import type { CloneFolders } from "./clone-folders.ts";
import { type Html, html } from "./html.ts";
import { worktreeAddress } from "./project-paths.ts";
import { removeBox } from "./remove-box.ts";
import type { WorktreeAnswer } from "./worktrees-answer.ts";

// A worktree with a name and a branch, which has the buttons.
type NamedWorktree = WorktreeAnswer & {
	readonly name: string;
	readonly branch: string;
};

export type WorktreeActsSetup = {
	readonly project: string;
	readonly folders: CloneFolders;
	// While a worktree of the clone is being changed, every button is greyed.
	readonly isChanging: boolean;
};

// Where the page shows the line of a row's buttons, and finds the row again
// after it has loaded anew.
export function rowPlace(name: string): string {
	return `row:${name}`;
}

// The last cell of a worktree's row. A worktree with a name and a branch has
// the buttons Bring up to date and Remove, each greyed when its refusal is
// not none, with the refusals under them; Remove opens a box that asks
// first. Another row shows its refusals in their place, the main folder
// none.
export class WorktreeActsCell {
	readonly #project: string;
	readonly #folders: CloneFolders;
	readonly #isChanging: boolean;

	constructor({ project, folders, isChanging }: WorktreeActsSetup) {
		this.#project = project;
		this.#folders = folders;
		this.#isChanging = isChanging;
	}

	render(worktree: WorktreeAnswer): Html {
		return hasButtons(worktree)
			? this.#buttonsCell(worktree)
			: html`<td class="acts">${refusalLines(worktree)}</td>`;
	}

	#buttonsCell(worktree: NamedWorktree): Html {
		const { name, upToDateRefusal, removeRefusal } = worktree;
		const address = worktreeAddress(this.#project, name);
		const bring = html`<button type="button" autocomplete="off" data-wt-action="bring-up-to-date" data-wt-address="${address}/bring-up-to-date"${this.#greyed(upToDateRefusal)}>Bring up to date</button>`;
		const remove = html`<button type="button" autocomplete="off" class="remove" data-wt-opens${this.#greyed(removeRefusal)}>Remove</button>`;
		return html`<td class="acts" data-wt-place="${rowPlace(name)}">${bring}${remove}${refusalLines(worktree)}${this.#box(worktree, address)}</td>`;
	}

	#greyed(refusal: string | null): Html {
		return refusal !== null || this.#isChanging ? html` disabled` : html``;
	}

	// Only a Remove that works opens its box.
	#box(worktree: NamedWorktree, address: string): Html {
		if (worktree.removeRefusal !== null || this.#isChanging) {
			return html``;
		}
		const folderText = this.#folders.folderText(worktree.folder);
		return removeBox({ ...worktree, folderText, address: `${address}/remove` });
	}
}

function hasButtons(worktree: WorktreeAnswer): worktree is NamedWorktree {
	const { main, name, branch } = worktree;
	return !main && name !== null && branch !== null;
}

// The main folder shows none. Another row shows each refusal that is not
// none, bringing up to date first, and two that are the same once.
function refusalLines({
	main,
	upToDateRefusal,
	removeRefusal,
}: WorktreeAnswer): Html {
	const lines = main
		? []
		: [...new Set([upToDateRefusal, removeRefusal])].filter(
				(line) => line !== null,
			);
	return html`${lines.map((line) => html`<span class="why small muted">${line}</span>`)}`;
}
