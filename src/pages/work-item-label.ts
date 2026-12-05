import type { WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";

// A work item as a page names it: its id, kind and title.
export function workItemLabel({ id, kind, title }: WorkItemAnswer): Html {
	return html`<strong>${id}</strong> <span class="muted">${kind}</span> ${title}`;
}
