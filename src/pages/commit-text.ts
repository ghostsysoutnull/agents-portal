import type { BranchAnswer } from "./commit-answer.ts";
import { type Html, html } from "./html.ts";
import { sessionLink } from "./session-link.ts";

// As git writes a commit's id when it shortens it.
const SHORT_ID_LENGTH = 7;

// Such as "7aa737f".
export function shortCommitId(commit: string): string {
	return commit.slice(0, SHORT_ID_LENGTH);
}

// Such as "main" for a branch of the clone, or "origin/main" for a remote's.
export function branchText({ name, remote }: BranchAnswer): string {
	return remote === undefined ? name : `${remote}/${name}`;
}

// Such as "session 13", linked to its page, or its author's name when no
// session made it.
export function commitWhoText(
	project: string,
	commit: { readonly session?: number; readonly author: string },
): Html {
	return commit.session === undefined
		? html`${commit.author}`
		: sessionLink(project, commit.session);
}
