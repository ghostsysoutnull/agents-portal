import { type Html, html } from "./html.ts";
import { activityPagePath } from "./project-paths.ts";
import { questionOpener } from "./question-opener.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { TimelineLane } from "./timeline-lane.ts";
import { timelineLegend } from "./timeline-legend.ts";
import { projectLiveCountText } from "./timeline-live-count.ts";
import { timelinePanel } from "./timeline-panel.ts";
import { PROJECT_SPENDING_WORDS } from "./timeline-spending-text.ts";
import { TimelineWindow } from "./timeline-window.ts";

// The section "Timeline" of the Activity page: a lane for each live session
// over the last minutes.
export class TimelineSection {
	readonly #project: string;
	readonly #timeZone: string;

	constructor(project: string, timeZone: string) {
		this.#project = project;
		this.#timeZone = timeZone;
	}

	render(answer: TimelineAnswer, chosen: TimelineChoice): Html {
		const heading = html`Timeline <span class="count">${projectLiveCountText(answer.sessions)}</span>`;
		if (answer.sessions.length === 0) {
			return timelinePanel(
				heading,
				html`<p class="muted">No session is live.</p>`,
			);
		}
		const project = this.#project;
		const timelineWindow = new TimelineWindow(answer, {
			chosen,
			owner: {
				pathOf: (choice) => activityPagePath(project, choice),
				spendingWords: PROJECT_SPENDING_WORDS,
			},
			timeZone: this.#timeZone,
		});
		const lane = new TimelineLane(timelineWindow.ground(), {
			project,
			waitingWords: questionOpener,
		});
		return timelineWindow.render(
			heading,
			html`${answer.sessions.map(
				(session) => html`${lane.render(session)}
`,
			)}${timelineLegend()}`,
		);
	}
}
