import type { WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { workItemLink } from "./work-item-link.ts";

// A work item as a page names it: its id, linked to its Item page, its kind
// and its title.
export function workItemLabel(
	project: string,
	{ id, kind, title }: WorkItemAnswer,
): Html {
	return html`<strong>${workItemLink(project, id)}</strong> <span class="muted">${kind}</span> ${title}`;
}
