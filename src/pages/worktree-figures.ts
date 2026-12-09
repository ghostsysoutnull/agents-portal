import { type Html, html } from "./html.ts";
import { countText } from "./tokens-figure.ts";
import type { WorktreeAnswer } from "./worktrees-answer.ts";

// The cells of a worktree's figures: behind, not pushed and not committed. A
// figure above 0 is amber, a 0 grey, and none reads "no data". A worktree
// whose folder is gone has one cell in place of the three.
export function figureCells(worktree: WorktreeAnswer): Html {
	if (worktree.gone) {
		return html`<td colspan="3"><span class="muted">its folder is gone</span></td>`;
	}
	const { behind, notPushed, notCommitted } = worktree;
	return html`<td class="number">${figure(behind, countText)}</td><td class="number">${figure(notPushed, commitsText)}</td><td>${figure(notCommitted, filesText)}</td>`;
}

function figure(count: number | null, words: (count: number) => string): Html {
	if (count === null) {
		return html`<span class="muted">no data</span>`;
	}
	const colour = count > 0 ? "amber" : "muted";
	return html`<span class="${colour}">${words(count)}</span>`;
}

function commitsText(count: number): string {
	return count === 0 ? "0" : countedWords(count, "commit");
}

function filesText(count: number): string {
	return count === 0 ? "nothing" : countedWords(count, "file");
}

// Such as "1 file" or "1,200 files".
function countedWords(count: number, word: string): string {
	return count === 1 ? `1 ${word}` : `${countText(count)} ${word}s`;
}
