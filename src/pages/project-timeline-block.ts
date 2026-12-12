import type { ProjectOnTimelineAnswer } from "./all-projects-activity-answer.ts";
import { type Html, html } from "./html.ts";
import { projectColourStyle, projectNameLink } from "./project-name-link.ts";
import { projectQuestionOpener } from "./question-opener.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { TimelineLane } from "./timeline-lane.ts";
import { projectSpending } from "./timeline-lane-spending.ts";
import { sessionsLiveText } from "./timeline-live-count.ts";

// A project's part of the panel "Timeline" on the page of all projects: a bar
// with its key, its name, how many of its sessions are live and how fast it
// spends now, in the project's colour, then its lanes. The words of a
// question that waits open it in the page's dialog.
export class ProjectTimelineBlock {
	readonly #ground: TimelineGround;
	readonly #chosen: TimelineChoice;

	constructor(ground: TimelineGround, chosen: TimelineChoice) {
		this.#ground = ground;
		this.#chosen = chosen;
	}

	render(project: ProjectOnTimelineAnswer): Html {
		const lane = new TimelineLane(this.#ground, {
			project: project.key,
			waitingWords: projectQuestionOpener(project.key),
		});
		return html`<div class="tl-group" style="${projectColourStyle(project)}">${this.#bar(project)}
${project.sessions.map(
	(session) => html`${lane.render(session)}
`,
)}</div>
`;
	}

	#bar(project: ProjectOnTimelineAnswer): Html {
		const { spending, sessions } = project;
		const live =
			sessions.length === 0
				? "no live session"
				: sessionsLiveText(sessions.length);
		return html`<div class="tl-project">${projectNameLink(project, this.#chosen)} <span class="live muted">${live}</span>${projectSpending(spending)}</div>`;
	}
}
