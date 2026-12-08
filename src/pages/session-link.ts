import { type Html, html } from "./html.ts";
import { sessionPath } from "./project-paths.ts";

// A session as a page writes it: its number, and the name it has now when it
// has one.
export type WrittenSession = {
	readonly number: number;
	readonly name?: string;
};

// A session linked to its Session page: the words for its number, "session 6"
// unless the caller's own place has others, such as "Session 6" or "6", then
// its name between quotation marks, inside the same link. The name stays on
// one line but where the page lets it break.
export function sessionLink(
	project: string,
	session: WrittenSession,
	numberWords = `session ${session.number}`,
): Html {
	return html`<a href="${sessionPath(project, session.number)}">${numberWords}${nameAfter(session.name)}</a>`;
}

// A session as a head writes it, such as Session 6 "session names".
export function sessionHeadWords({ number, name }: WrittenSession): Html {
	return html`Session ${number}${nameAfter(name)}`;
}

function nameAfter(name: string | undefined): Html {
	return name === undefined
		? html``
		: html` <span class="s-name">${`"${name}"`}</span>`;
}
