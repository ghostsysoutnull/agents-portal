import { ASK_LIMIT, UPDATE_INTERVAL } from "./activity-view.ts";
import type { AllProjectsActivityAnswer } from "./all-projects-activity-answer.ts";
import { AllProjectsTimelineSection } from "./all-projects-timeline-section.ts";
import { FreshnessLines } from "./freshness-lines.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { pagesRow } from "./pages-row.ts";
import { selfUpdate } from "./self-update.ts";
import { TimeText } from "./time-text.ts";
import type { TimelineChoice } from "./timeline-choice.ts";

const TITLE = "Activity of all projects";

// The Activity page of all projects: what is happening now in every project,
// made from what the activity address of all projects answers, and what the
// human chose on the timeline's switches. It updates itself as a project's
// Activity page does.
export class AllProjectsActivityView {
	readonly #answer: AllProjectsActivityAnswer;
	readonly #chosen: TimelineChoice;
	readonly #timeZone: string;

	constructor(
		answer: AllProjectsActivityAnswer,
		chosen: TimelineChoice,
		timeZone: string,
	) {
		this.#answer = answer;
		this.#chosen = chosen;
		this.#timeZone = timeZone;
	}

	render(): Html {
		return framedPage({
			title: TITLE,
			beforeMain: selfUpdate(UPDATE_INTERVAL, ASK_LIMIT),
			mainClass: "wide",
			main: html`${this.#head()}
${new AllProjectsTimelineSection(this.#timeZone).render(this.#answer, this.#chosen)}`,
		});
	}

	// Until every page's row of links has this page's own link, the row is
	// that of a page of no project, with no link marked.
	#head(): Html {
		const { asOf } = this.#answer;
		const times = new TimeText(this.#timeZone, asOf);
		const freshness = new FreshnessLines(times, UPDATE_INTERVAL);
		return html`<header class="page-head">
${pagesRow({ marked: "none" })}
<h1>${TITLE}</h1>
<div class="status">
${freshness.render(asOf)}
</div>
</header>`;
	}
}
