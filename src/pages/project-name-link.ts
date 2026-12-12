import type { ProjectOnTimelineAnswer } from "./all-projects-activity-answer.ts";
import { type Html, html } from "./html.ts";
import { activityPagePath } from "./project-paths.ts";
import type { TimelineChoice } from "./timeline-choice.ts";

// A project on the page of all projects: its key on a patch of its colour and
// its name, one link to its Activity page with that page's window and models.
// The colour is the --proj of the element it stands in.
export function projectNameLink(
	{ key, name }: Pick<ProjectOnTimelineAnswer, "key" | "name">,
	chosen: TimelineChoice,
): Html {
	return html`<a class="pname" href="${activityPagePath(key, chosen)}"><span class="pkey">${key}</span> ${name}</a>`;
}

// The style that gives an element the project's colour, as --proj.
export function projectColourStyle({
	colour,
}: Pick<ProjectOnTimelineAnswer, "colour">): string {
	return `--proj:var(--proj-${colour})`;
}
