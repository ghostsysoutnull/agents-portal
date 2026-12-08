import { type Html, html } from "./html.ts";
import { retrospectivePath } from "./project-paths.ts";

// A retrospective's number, linked to its Retrospective page. The number is
// written as the agents' text writes it, with no thousands separated.
export function retrospectiveLink(project: string, number: number): Html {
	return html`<a href="${retrospectivePath(project, number)}">${number}</a>`;
}
