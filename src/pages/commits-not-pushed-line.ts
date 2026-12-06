import { type Html, html } from "./html.ts";
import type { CommitsNotPushedAnswer } from "./project-answer.ts";

// The line on the commits not pushed, in the head of the Project page. It is
// muted when it has nothing to tell: no commit, or none waiting.
export function commitsNotPushedLine(
	notPushed: CommitsNotPushedAnswer | undefined,
): Html {
	if (notPushed === undefined) {
		return html`<p class="muted">Commits: no data.</p>`;
	}
	if (notPushed.count === 0) {
		return html`<p class="muted">No commit waits to be pushed.</p>`;
	}
	return html`<p>${notPushedText(notPushed)}.</p>`;
}

// Such as "3 commits not pushed, on main", or "5 commits not pushed: 3 on
// main, 4 on next". A commit that two branches have counts under each.
function notPushedText({ count, branches }: CommitsNotPushedAnswer): string {
	const commits = count === 1 ? "1 commit" : `${count} commits`;
	const [onlyBranch, ...otherBranches] = branches;
	if (onlyBranch === undefined) {
		return `${commits} not pushed`;
	}
	if (otherBranches.length === 0) {
		return `${commits} not pushed, on ${onlyBranch.name}`;
	}
	const counts = branches.map((branch) => `${branch.count} on ${branch.name}`);
	return `${commits} not pushed: ${counts.join(", ")}`;
}
