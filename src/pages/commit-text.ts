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

// Such as "session 13", with its name when it has one, linked to its page,
// or its author's name when no session made it.
export function commitWhoText(
	project: string,
	commit: {
		readonly session?: number;
		readonly sessionName?: string;
		readonly author: string;
	},
): Html {
	const { session, sessionName } = commit;
	return session === undefined
		? html`${commit.author}`
		: sessionLink(project, { number: session, name: sessionName });
}
