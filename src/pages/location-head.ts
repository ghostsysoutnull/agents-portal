import type { ProjectIdentity } from "./activity-head.ts";
import { asOfClock } from "./as-of-clock.ts";
import { type Html, html } from "./html.ts";
import { type MarkedPage, pagesRow } from "./pages-row.ts";
import { projectPath } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

type LocationHead = {
	readonly project: ProjectIdentity;
	readonly asOf: string;
	// The link of the row that is the page itself; none when the page has none.
	readonly marked?: MarkedPage;
};

// The head of a page that is a place in a project, which stays at the top of
// the window: on the left the project, linked to its page, its key and a
// control that says where in the project the page is; on the right when the
// page was loaded.
export function controlledHead(
	times: TimeText,
	{
		project,
		asOf,
		marked = "none",
		control,
	}: LocationHead & { readonly control: Html },
): Html {
	return html`<header class="page-head">
${pagesRow({ project: project.key, marked })}
<div class="title controlled"><h1>${projectAndSeparator(project)}</h1>${control}</div>
<div class="status">${asOfClock(times, asOf)}</div>
</header>`;
}

// The same, with the place's name in the heading in place of a control.
export function placeHead(
	times: TimeText,
	{
		project,
		asOf,
		marked = "none",
		place,
	}: LocationHead & { readonly place: string },
): Html {
	return html`<header class="page-head">
${pagesRow({ project: project.key, marked })}
<h1>${projectAndSeparator(project)} ${place}</h1>
<div class="status">${asOfClock(times, asOf)}</div>
</header>`;
}

function projectAndSeparator({ key, name }: ProjectIdentity): Html {
	return html`<a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span> <span class="sep">/</span>`;
}
