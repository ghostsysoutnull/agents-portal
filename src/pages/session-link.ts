import { type Html, html } from "./html.ts";
import { sessionPath } from "./project-paths.ts";

// Such as "session 6".
export function sessionText(session: number): string {
	return `session ${session}`;
}

// A session's number, linked to its Session page. The words that carry the link
// are "session 6" unless the caller's own place has others, such as "6".
export function sessionLink(
	project: string,
	session: number,
	words = sessionText(session),
): Html {
	return html`<a href="${sessionPath(project, session)}">${words}</a>`;
}
