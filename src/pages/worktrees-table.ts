import type { CloneFolders } from "./clone-folders.ts";
import { type Html, html } from "./html.ts";
import { mainFolderMark, noBranchMark } from "./marks.ts";
import { SessionsAtWorkCell } from "./sessions-at-work-cell.ts";
import type { TimeText } from "./time-text.ts";
import { figureCells } from "./worktree-figures.ts";
import type { WorktreeAnswer } from "./worktrees-answer.ts";

// The table of a clone's worktrees, one row for each, the main folder first.
// Until the buttons come, a row shows its refusals in their place.
export class WorktreesTable {
	readonly #times: TimeText;
	readonly #folders: CloneFolders;
	readonly #sessionsCell: SessionsAtWorkCell;

	constructor(project: string, times: TimeText, folders: CloneFolders) {
		this.#times = times;
		this.#folders = folders;
		this.#sessionsCell = new SessionsAtWorkCell(project);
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
		return html`<tr>${this.#folderCell(worktree)}${branchCell(worktree)}${this.#sessionsCell.render(worktree)}${figureCells(worktree)}${this.#lastWorkedCell(worktree)}${refusalsCell(worktree)}</tr>
`;
	}

	#folderCell({ folder, main, branch }: WorktreeAnswer): Html {
		const marks = [
			...(main ? [mainFolderMark()] : []),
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

// The main folder shows nothing here. Another row shows each refusal that is
// not none, bringing up to date first, and two that are the same once.
function refusalsCell({
	main,
	upToDateRefusal,
	removeRefusal,
}: WorktreeAnswer): Html {
	const lines = main
		? []
		: [...new Set([upToDateRefusal, removeRefusal])].filter(
				(line) => line !== null,
			);
	return html`<td class="acts">${lines.map((line) => html`<span class="why small muted">${line}</span>`)}</td>`;
}
