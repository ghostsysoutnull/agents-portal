import { isGitHubRepository } from "./github-repository.ts";
import { type Html, html } from "./html.ts";

// A text an agent wrote, with each path in it linked to its file on GitHub,
// or shown as it is.
export type PathLinks = { readonly render: (text: string) => Html };

export const NO_PATH_LINKS: PathLinks = { render: (text) => html`${text}` };

// The rules of a path, from "A path in a text" of the pages' design. A part
// is letters, digits, ".", "_" and "-", and is not "." or "..". The first part
// has a "." only as its first character, and the last ends in an extension.
// Before the path stands none of the characters of an address, a home folder
// or a variable, and after it none that would go on with a name. A "." after
// it ends a sentence.
const NOT_BEFORE = "(?<![A-Za-z0-9/._~:@$=?#&%-])";
const FIRST_PART = String.raw`\.?[A-Za-z0-9_-]+`;
const PART = String.raw`(?!\.{1,2}(?![A-Za-z0-9._-]))[A-Za-z0-9._-]+`;
const LAST_PART = String.raw`[A-Za-z0-9._-]*\.[A-Za-z][A-Za-z0-9]*`;
const NOT_AFTER = "(?![A-Za-z0-9/_-])";
const PATHS = new RegExp(
	`${NOT_BEFORE}${FIRST_PART}(?:/${PART})*/${LAST_PART}${NOT_AFTER}`,
	"g",
);

// Paths are linked only to a repository on GitHub. With no repository, or
// another place, the text is shown as it is.
export function pathLinksTo(repositoryWeb: string | undefined): PathLinks {
	if (repositoryWeb === undefined || !isGitHubRepository(repositoryWeb)) {
		return NO_PATH_LINKS;
	}
	return { render: (text) => withPathsLinked(text, repositoryWeb) };
}

// The file on the repository's default branch, which GitHub shows at HEAD.
function withPathsLinked(text: string, repositoryWeb: string): Html {
	const pieces: Html[] = [];
	let shownTo = 0;
	for (const { 0: path, index } of text.matchAll(PATHS)) {
		const file = `${repositoryWeb}/blob/HEAD/${path}`;
		pieces.push(
			html`${text.slice(shownTo, index)}<a href="${file}" rel="noreferrer">${path}</a>`,
		);
		shownTo = index + path.length;
	}
	return html`${pieces}${text.slice(shownTo)}`;
}
