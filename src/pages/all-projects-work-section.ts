import type {
	AllProjectsActivityAnswer,
	AllProjectsWorkItemAnswer,
	ProjectOnTimelineAnswer,
} from "./all-projects-activity-answer.ts";
import { ByProject } from "./by-project.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import { projectColourStyle, projectNameLink } from "./project-name-link.ts";
import { projectQuestionOpener } from "./question-opener.ts";
import type { TimeText } from "./time-text.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { countText } from "./tokens-figure.ts";
import { UnderWayCells } from "./under-way-cells.ts";

// A project with the cells of its work items under way.
type ProjectWork = {
	readonly project: ProjectOnTimelineAnswer;
	readonly cells: UnderWayCells;
};

// The panel "Work" of the Activity page of all projects: a row for each work
// item a session holds, in the order of the projects, with the project
// before the cells its own Activity page writes. The runs at work on it are
// those of its project's lanes.
export class AllProjectsWorkSection {
	readonly #times: TimeText;
	readonly #chosen: TimelineChoice;

	constructor(times: TimeText, chosen: TimelineChoice) {
		this.#times = times;
		this.#chosen = chosen;
	}

	render({
		projects,
		work,
	}: Pick<AllProjectsActivityAnswer, "projects" | "work">): Html {
		if (work.length === 0) {
			return panel(
				html`Work`,
				html`<p class="muted">No work item is held.</p>`,
			);
		}
		const ofProjects = new ByProject(projects, (project) =>
			this.#projectWorkOf(project),
		);
		return panel(
			html`Work <span class="count">${heldText(work)}</span>`,
			html`<table>
<thead><tr><th>Project</th><th>Work item</th><th>Held by</th><th>At work on it now</th><th>Last thing that happened</th></tr></thead>
<tbody>${work.map((workItem) => this.#row(workItem, ofProjects.get(workItem.project)))}</tbody>
</table>`,
		);
	}

	#projectWorkOf(project: ProjectOnTimelineAnswer): ProjectWork {
		const { key, sessions } = project;
		const cells = new UnderWayCells(this.#times, {
			project: key,
			sessions,
			opener: projectQuestionOpener(key),
		});
		return { project, cells };
	}

	#row(
		workItem: AllProjectsWorkItemAnswer,
		{ project, cells }: ProjectWork,
	): Html {
		return html`<tr style="${projectColourStyle(project)}"><td class="proj">${projectNameLink(project, this.#chosen)}</td>${cells.write(workItem)}</tr>
`;
	}
}

// Such as "2 held, in 2 projects" or "1 held, in 1 project". The projects
// counted are those with a held work item.
function heldText(work: readonly AllProjectsWorkItemAnswer[]): string {
	const projects = new Set(work.map(({ project }) => project)).size;
	const projectsWord = projects === 1 ? "project" : "projects";
	return `${countText(work.length)} held, in ${countText(projects)} ${projectsWord}`;
}
