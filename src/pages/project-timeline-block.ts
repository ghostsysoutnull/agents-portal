import type { ProjectOnTimelineAnswer } from "./all-projects-activity-answer.ts";
import { type Html, html } from "./html.ts";
import { activityPagePath } from "./project-paths.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import type { TimelineGround } from "./timeline-ground.ts";
import { TimelineLane, type WaitingWords } from "./timeline-lane.ts";
import { projectSpending } from "./timeline-lane-spending.ts";
import { sessionsLiveText } from "./timeline-live-count.ts";

// Until the page of all projects has the question's dialog, the words of a
// question that waits open nothing.
const plainWords: WaitingWords = (_question, words) => html`${words}`;

// A project's part of the panel "Timeline" on the page of all projects: a bar
// with its key, its name, how many of its sessions are live and how fast it
// spends now, in the project's colour, then its lanes.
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
			waitingWords: plainWords,
		});
		return html`<div class="tl-group" style="--proj:var(--proj-${project.colour})">${this.#bar(project)}
${project.sessions.map(
	(session) => html`${lane.render(session)}
`,
)}</div>
`;
	}

	// The key and the name lead to the project's Activity page, with this
	// page's window and models.
	#bar({ key, name, spending, sessions }: ProjectOnTimelineAnswer): Html {
		const live =
			sessions.length === 0
				? "no live session"
				: sessionsLiveText(sessions.length);
		return html`<div class="tl-project"><a class="pname" href="${activityPagePath(key, this.#chosen)}"><span class="pkey">${key}</span> ${name}</a> <span class="live muted">${live}</span>${projectSpending(spending)}</div>`;
	}
}
