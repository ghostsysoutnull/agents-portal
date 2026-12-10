import type { CloneFolders } from "./clone-folders.ts";
import { type Html, html } from "./html.ts";
import { canBeRemovedMark, mainFolderMark, noBranchMark } from "./marks.ts";
import { SessionsAtWorkCell } from "./sessions-at-work-cell.ts";
import type { TimeText } from "./time-text.ts";
import { WorktreeActsCell } from "./worktree-acts-cell.ts";
import { figureCells } from "./worktree-figures.ts";
import type { WorktreeAnswer } from "./worktrees-answer.ts";

export type WorktreesTableSetup = {
	readonly project: string;
	readonly times: TimeText;
	readonly folders: CloneFolders;
	readonly isChanging: boolean;
};

// The table of a clone's worktrees, one row for each, the main folder first,
// each with its buttons last.
export class WorktreesTable {
	readonly #times: TimeText;
	readonly #folders: CloneFolders;
	readonly #isChanging: boolean;
	readonly #sessionsCell: SessionsAtWorkCell;
	readonly #actsCell: WorktreeActsCell;

	constructor({ project, times, folders, isChanging }: WorktreesTableSetup) {
		this.#times = times;
		this.#folders = folders;
		this.#isChanging = isChanging;
		this.#sessionsCell = new SessionsAtWorkCell(project);
		this.#actsCell = new WorktreeActsCell({ project, folders, isChanging });
	}

	render(worktrees: readonly WorktreeAnswer[]): Html {
		return html`<table class="live wt">
<thead><tr><th>Folder</th><th>Branch</th><th>Session</th><th class="number">Behind</th><th class="number">Not pushed</th><th>Not committed</th><th>A session last worked</th><th></th></tr></thead>
<tbody>
${worktrees.map((worktree) => this.#row(worktree))}
</tbody>
</table>`;
	}

	#row(worktree: WorktreeAnswer): Html {
		return html`<tr>${this.#folderCell(worktree)}${branchCell(worktree)}${this.#sessionsCell.render(worktree)}${figureCells(worktree)}${this.#lastWorkedCell(worktree)}${this.#actsCell.render(worktree)}</tr>
`;
	}

	#folderCell({ folder, main, branch, canBeRemoved }: WorktreeAnswer): Html {
		const marks = [
			...(main ? [mainFolderMark()] : []),
			...(canBeRemoved && !this.#isChanging ? [canBeRemovedMark()] : []),
			...(branch === null ? [noBranchMark()] : []),
		];
		return html`<td><span class="folder">${this.#folders.folderText(folder)}</span>${marks.map((mark) => html` ${mark}`)}</td>`;
	}

	#lastWorkedCell({ lastWorked }: WorktreeAnswer): Html {
		if (lastWorked === null) {
			return html`<td class="time"><span class="muted">none known</span></td>`;
		}
		const times = this.#times;
		return html`<td class="time">${times.clockTime(lastWorked)}, ${times.ago(lastWorked)}</td>`;
	}
}

function branchCell({ branch, head }: WorktreeAnswer): Html {
	if (branch !== null) {
		return html`<td>${branch}</td>`;
	}
	return html`<td><span class="muted">none, at ${head ?? "no data"}</span></td>`;
}
