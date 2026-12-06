import type { ProjectIdentity } from "./activity-head.ts";
import { asOfClock } from "./as-of-clock.ts";
import { type Html, html } from "./html.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

// The head of a page that is a place in a project, which stays at the top of
// the window: on the left the project, linked to its page, its key and where
// in the project the page is, such as "Slice 15"; on the right when the page
// was loaded.
export function locationHead(
	times: TimeText,
	{
		project,
		place,
		asOf,
	}: {
		readonly project: ProjectIdentity;
		readonly place: string;
		readonly asOf: string;
	},
): Html {
	const { key, name } = project;
	return html`<header class="page-head">
<div class="title"><h1><a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span> <span class="sep">/</span> ${place}</h1></div>
<div class="status">${asOfClock(times, asOf)}</div>
</header>`;
}
