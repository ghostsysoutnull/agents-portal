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
// its name in a box beside it, inside the same link. The link's underline runs
// under the number alone. With no name the link is the number alone.
export function sessionLink(
	project: string,
	session: WrittenSession,
	numberWords = `session ${session.number}`,
): Html {
	const href = sessionPath(project, session.number);
	return session.name === undefined
		? html`<a href="${href}">${numberWords}</a>`
		: html`<a class="s-link" href="${href}">${numberAndName(numberWords, session.name)}</a>`;
}

// A session as a head writes it: Session 6 and its name in a box.
export function sessionHeadWords({ number, name }: WrittenSession): Html {
	return name === undefined
		? html`Session ${number}`
		: html`<span class="s-link">${numberAndName(`Session ${number}`, name)}</span>`;
}

// A session as a head reads in a tab's title, where no box can stand: the name
// stays between quotation marks, as writeSession has it.
export function sessionHeadText({ number, name }: WrittenSession): string {
	const numberWords = `Session ${number}`;
	return name === undefined ? numberWords : `${numberWords} "${name}"`;
}

// The name stays on one line but where the page lets it break.
export function nameBox(name: string): Html {
	return html`<span class="s-name">${name}</span>`;
}

function numberAndName(numberWords: string, name: string): Html {
	return html`<span class="s-num">${numberWords}</span> ${nameBox(name)}`;
}
