import { type Html, html } from "./html.ts";
import { activityPath, totalsPath } from "./project-paths.ts";

// The links to a project's Activity page and its Quality page, side by side.
export function activityAndQualityLinks(project: string): Html {
	return html`<a href="${activityPath(project)}">Activity</a> <span class="muted">·</span> <a href="${totalsPath(project)}">Quality</a>`;
}
