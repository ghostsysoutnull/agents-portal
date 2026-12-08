import { shortCommitId } from "./commit-text.ts";
import { isGitHubRepository } from "./github-repository.ts";
import { type Html, html } from "./html.ts";

const COMMIT_PAGE = "/commit/";

// A commit's short id, linked to its page on GitHub when it has one. A web
// address of another place is never linked, though no answer gives one.
export function commitIdLink(commit: {
	readonly id: string;
	readonly web?: string;
}): Html {
	const shortId = shortCommitId(commit.id);
	if (commit.web === undefined || !isOfGitHubRepository(commit.web)) {
		return html`${shortId}`;
	}
	return html`<a href="${commit.web}" rel="noreferrer">${shortId}</a>`;
}

// A commit's page is its repository's address, then "/commit/" and its id.
function isOfGitHubRepository(commitWeb: string): boolean {
	const repositoryEnd = commitWeb.lastIndexOf(COMMIT_PAGE);
	return (
		repositoryEnd !== -1 &&
		isGitHubRepository(commitWeb.slice(0, repositoryEnd))
	);
}
