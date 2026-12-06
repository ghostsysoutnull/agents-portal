import { shortCommitId } from "./commit-text.ts";
import { type Html, html } from "./html.ts";

// The one place a page may leave the portal for.
const GITHUB = "https://github.com/";

// A commit's short id, linked to its page on GitHub when it has one. A web
// address of another place is never linked, though no answer gives one.
export function commitIdLink(commit: {
	readonly id: string;
	readonly web?: string;
}): Html {
	const shortId = shortCommitId(commit.id);
	if (commit.web === undefined || !commit.web.startsWith(GITHUB)) {
		return html`${shortId}`;
	}
	return html`<a href="${commit.web}" rel="noreferrer">${shortId}</a>`;
}
