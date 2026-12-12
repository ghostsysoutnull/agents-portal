import {
	ANSWER_CALL_LIMIT,
	ASK_LIMIT,
	UPDATE_INTERVAL,
} from "./activity-view.ts";
import type { AllProjectsActivityAnswer } from "./all-projects-activity-answer.ts";
import { AllProjectsFeedSection } from "./all-projects-feed-section.ts";
import { AllProjectsQuestionsData } from "./all-projects-questions-data.ts";
import { AllProjectsTimelineSection } from "./all-projects-timeline-section.ts";
import { AllProjectsWorkSection } from "./all-projects-work-section.ts";
import { FreshnessLines } from "./freshness-lines.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { pagesRow } from "./pages-row.ts";
import { allProjectsQuestionDialog } from "./question-dialog.ts";
import { questionDialogScript } from "./question-dialog-script.ts";
import { questionsInProjects } from "./question-in-project.ts";
import { selfUpdate } from "./self-update.ts";
import { TimeText } from "./time-text.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { WaitingForYouSection } from "./waiting-for-you-section.ts";

const TITLE = "Activity of all projects";

// The Activity page of all projects: what is happening now in every project,
// made from what the activity address of all projects answers, and what the
// human chose on the timeline's switches. It updates itself, and opens and
// answers a question in its dialog, as a project's Activity page does.
export class AllProjectsActivityView {
	readonly #answer: AllProjectsActivityAnswer;
	readonly #chosen: TimelineChoice;
	readonly #timeZone: string;
	readonly #times: TimeText;

	constructor(
		answer: AllProjectsActivityAnswer,
		chosen: TimelineChoice,
		timeZone: string,
	) {
		this.#answer = answer;
		this.#chosen = chosen;
		this.#timeZone = timeZone;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({
			title: TITLE,
			beforeMain: html`${selfUpdate(UPDATE_INTERVAL, ASK_LIMIT)}
${allProjectsQuestionDialog()}
${questionDialogScript(ANSWER_CALL_LIMIT)}`,
			mainClass: "wide",
			main: this.#main(),
		});
	}

	#main(): Html {
		const questions = questionsInProjects(this.#answer);
		const timeline = new AllProjectsTimelineSection(this.#timeZone);
		return html`${this.#head()}
${new WaitingForYouSection(this.#times, this.#chosen).render(questions)}
${timeline.render(this.#answer, this.#chosen)}
${new AllProjectsWorkSection(this.#times, this.#chosen).render(this.#answer)}
${new AllProjectsFeedSection(this.#times, this.#chosen).render(this.#answer)}
${new AllProjectsQuestionsData(this.#times).render(questions)}`;
	}

	// Until every page's row of links has this page's own link, the row is
	// that of a page of no project, with no link marked.
	#head(): Html {
		const { asOf } = this.#answer;
		const freshness = new FreshnessLines(this.#times, UPDATE_INTERVAL);
		return html`<header class="page-head">
${pagesRow({ marked: "all-projects-activity" })}
<h1>${TITLE}</h1>
<div class="status">
${freshness.render(asOf)}
</div>
</header>`;
	}
}
