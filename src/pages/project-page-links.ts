import { type Html, html } from "./html.ts";
import { activityPath, totalsPath, worktreesPath } from "./project-paths.ts";

const SEPARATOR = html` <span class="muted">·</span> `;

// The links to a project's Activity page and its Quality page, side by side.
export function activityAndQualityLinks(project: string): Html {
	return html`<a href="${activityPath(project)}">Activity</a>${SEPARATOR}<a href="${totalsPath(project)}">Quality</a>`;
}

// The links of the Project page's head: those two, and its Worktrees page.
export function projectHeadLinks(project: string): Html {
	return html`${activityAndQualityLinks(project)}${SEPARATOR}<a href="${worktreesPath(project)}">Worktrees</a>`;
}
