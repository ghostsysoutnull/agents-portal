import { type Html, html } from "./html.ts";
import { itemPath } from "./project-paths.ts";

// A work item's id, linked to its Item page.
export function workItemLink(project: string, item: string): Html {
	return html`<a href="${itemPath(project, item)}">${item}</a>`;
}
