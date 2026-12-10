import { basename } from "node:path";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { worktreesAddress } from "./project-paths.ts";
import type { ListedCloneAnswer } from "./worktrees-answer.ts";

// Where the page shows the line of "Make it", and finds it again after it
// has loaded anew.
export const MAKE_PLACE = "make";

// The id of the box for the name, which the page's script reads.
export const NAME_BOX_ID = "wt-name";

// The panel "A new worktree": a box for the name and the button "Make it",
// both greyed while a worktree of the clone is being changed, and what a
// making does.
export function newWorktreePanel(
	project: string,
	clone: ListedCloneAnswer,
): Html {
	const greyed = clone.changing ? html` disabled` : html``;
	return panel(
		html`A new worktree`,
		html`<div data-wt-place="${MAKE_PLACE}">
<form class="new-wt"><label for="${NAME_BOX_ID}">Name</label> <input id="${NAME_BOX_ID}" type="text" autocomplete="off" aria-describedby="wt-hint"${greyed}> <button type="button" autocomplete="off" data-wt-action="make" data-wt-address="${worktreesAddress(project)}"${greyed}>Make it</button></form>
<p class="muted small" id="wt-hint">Makes the folder <code>${basename(clone.folder)}-</code> and the name beside the main folder, on a new branch of that name, which starts at ${startText(clone.mainBranch)}, fetched first when it is on a remote. Then runs this project's own steps for a worktree. It can take a minute.</p>
</div>`,
	);
}

function startText(mainBranch: string | null): Html {
	return mainBranch === null
		? html`the main branch`
		: html`<code>${mainBranch}</code>`;
}
