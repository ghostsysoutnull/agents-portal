import type { AllProjectsActivityAnswer } from "./all-projects-activity-answer.ts";
import { type Html, html } from "./html.ts";
import { allProjectsActivityPagePath } from "./project-paths.ts";
import { ProjectTimelineBlock } from "./project-timeline-block.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { timelineLegend } from "./timeline-legend.ts";
import { allProjectsLiveCountText } from "./timeline-live-count.ts";
import { timelinePanel } from "./timeline-panel.ts";
import { ALL_PROJECTS_SPENDING_WORDS } from "./timeline-spending-text.ts";
import { type TimelineOwner, TimelineWindow } from "./timeline-window.ts";

const ALL_PROJECTS_OWNER: TimelineOwner = {
	pathOf: allProjectsActivityPagePath,
	spendingWords: ALL_PROJECTS_SPENDING_WORDS,
};

// The panel "Timeline" of the page of all projects: the spending of all
// projects, then a block for each project with its lanes. It keeps its
// switches and its spending with no live session in any project, since a
// session that ended in the last 60 seconds still counts in the spending.
export class AllProjectsTimelineSection {
	readonly #timeZone: string;

	constructor(timeZone: string) {
		this.#timeZone = timeZone;
	}

	render(answer: AllProjectsActivityAnswer, chosen: TimelineChoice): Html {
		const { projects } = answer;
		if (projects.length === 0) {
			return timelinePanel(
				html`Timeline`,
				html`<p class="muted">No project yet.</p>`,
			);
		}
		const count = allProjectsLiveCountText(
			projects.map(({ sessions }) => sessions),
		);
		const timeline = asOneTimeline(answer);
		const timelineWindow = new TimelineWindow(timeline, {
			chosen,
			owner: ALL_PROJECTS_OWNER,
			timeZone: this.#timeZone,
		});
		const block = new ProjectTimelineBlock(timelineWindow.ground(), chosen);
		const legend = timeline.sessions.length === 0 ? html`` : timelineLegend();
		return timelineWindow.render(
			html`Timeline <span class="count">${count}</span>`,
			html`${projects.map((project) => block.render(project))}${legend}`,
		);
	}
}

// The lanes of every project as one timeline, whose spending is that of
// every project together.
function asOneTimeline({
	projects,
	...window
}: AllProjectsActivityAnswer): TimelineAnswer {
	return { ...window, sessions: projects.flatMap(({ sessions }) => sessions) };
}
