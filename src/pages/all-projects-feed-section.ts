import type {
	AllProjectsActivityAnswer,
	AllProjectsFeedEntry,
	ProjectOnTimelineAnswer,
} from "./all-projects-activity-answer.ts";
import { ByProject } from "./by-project.ts";
import { FeedCells } from "./feed-cells.ts";
import { NOTHING_HAPPENED } from "./feed-section.ts";
import { type Html, html } from "./html.ts";
import { whatHappenedColour } from "./marks.ts";
import { panel } from "./panel.ts";
import { projectColourStyle, projectNameLink } from "./project-name-link.ts";
import type { TimeText } from "./time-text.ts";
import type { TimelineChoice } from "./timeline-choice.ts";

// A project with the cells of its feed's lines.
type ProjectFeed = {
	readonly project: ProjectOnTimelineAnswer;
	readonly cells: FeedCells;
};

// The panel "Feed" of the Activity page of all projects: a line for each of
// the newest entries of every project's feed, newest first, as its project's
// Activity page writes it, with the project after the time. The stripe at
// the line's left edge is the colour of what happened, and the tint behind
// it the project's.
export class AllProjectsFeedSection {
	readonly #times: TimeText;
	readonly #chosen: TimelineChoice;

	constructor(times: TimeText, chosen: TimelineChoice) {
		this.#times = times;
		this.#chosen = chosen;
	}

	render({
		projects,
		feed,
	}: Pick<AllProjectsActivityAnswer, "projects" | "feed">): Html {
		if (feed.length === 0) {
			return panel(html`Feed`, NOTHING_HAPPENED);
		}
		const ofProjects = new ByProject(projects, (project) => ({
			project,
			cells: new FeedCells(this.#times, project.key),
		}));
		return panel(
			html`Feed <span class="count">${lastThingsText(feed.length)}, of all projects</span>`,
			html`<table class="feed">
<thead><tr><th>Time</th><th>Project</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${feed.map((entry) => this.#row(entry, ofProjects.get(entry.project)))}</tbody>
</table>`,
		);
	}

	#row(entry: AllProjectsFeedEntry, { project, cells }: ProjectFeed): Html {
		return html`<tr style="${projectColourStyle(project)}" class="strip-${whatHappenedColour(entry.what)}">${cells.timeCell(entry)}<td class="proj">${projectNameLink(project, this.#chosen)}</td>${cells.whoAndWhatCells(entry)}</tr>
`;
	}
}

// Such as "the last 20 things", or "the last thing" for one. The answer
// gives at most 20.
function lastThingsText(count: number): string {
	return count === 1 ? "the last thing" : `the last ${count} things`;
}
