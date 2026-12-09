import type { ProjectIdentity } from "./activity-head.ts";
import { asOfClock } from "./as-of-clock.ts";
import { type Html, html } from "./html.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

type LocationHead = {
	readonly project: ProjectIdentity;
	readonly asOf: string;
};

// The head of a page that is a place in a project, which stays at the top of
// the window: on the left the project, linked to its page, its key and a
// control that says where in the project the page is; on the right when the
// page was loaded.
export function controlledHead(
	times: TimeText,
	{ project, asOf, control }: LocationHead & { readonly control: Html },
): Html {
	return html`<header class="page-head">
<div class="title controlled"><h1>${projectAndSeparator(project)}</h1>${control}</div>
<div class="status">${asOfClock(times, asOf)}</div>
</header>`;
}

// The same, with the place's name in the heading in place of a control.
export function placeHead(
	times: TimeText,
	{ project, asOf, place }: LocationHead & { readonly place: string },
): Html {
	return html`<header class="page-head">
<h1>${projectAndSeparator(project)} ${place}</h1>
<div class="status">${asOfClock(times, asOf)}</div>
</header>`;
}

function projectAndSeparator({ key, name }: ProjectIdentity): Html {
	return html`<a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span> <span class="sep">/</span>`;
}
