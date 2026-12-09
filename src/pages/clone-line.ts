import type { CloneFolders } from "./clone-folders.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import type { ListedCloneAnswer, WorktreeAnswer } from "./worktrees-answer.ts";

// What the line above the table is about.
export type CloneLineParts = {
	readonly clone: ListedCloneAnswer;
	readonly worktrees: readonly WorktreeAnswer[];
	readonly command: string;
};

// The line above the table of worktrees: where the clone's folders are, how
// behind is counted, and that the page fetches nothing.
export function cloneLine(
	times: TimeText,
	folders: CloneFolders,
	listed: CloneLineParts,
): Html {
	return html`<p class="muted small">The clone's folders are in <code>${folders.parentText()}</code>. ${behindSentences(times, listed)} This page fetches nothing.</p>`;
}

// With a main branch that is there, behind is counted in every row.
function behindSentences(
	times: TimeText,
	{ clone, worktrees, command }: CloneLineParts,
): Html {
	const { mainBranch, lastFetch } = clone;
	if (mainBranch === null) {
		return html`No main branch is named, so behind is not counted. Run this in the clone: <code>${command}</code>`;
	}
	if (worktrees.every(({ behind }) => behind === null)) {
		return html`The main branch <code>${mainBranch}</code> is not there, so behind is not counted. Run this in the clone with --main-branch: <code>${command}</code>`;
	}
	if (lastFetch === null) {
		return html`Behind is counted against <code>${mainBranch}</code>. When the clone last fetched is not known.`;
	}
	return html`Behind is counted against <code>${mainBranch}</code> as the clone last fetched it, at <span class="time">${times.clockTime(lastFetch)}</span>, ${times.ago(lastFetch)}.`;
}
