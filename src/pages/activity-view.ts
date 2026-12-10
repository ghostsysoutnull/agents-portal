import type { ActivityAnswer } from "./activity-answer.ts";
import { ActivityHead, type ProjectIdentity } from "./activity-head.ts";
import { FeedSection } from "./feed-section.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { questionDialog } from "./question-dialog.ts";
import { questionDialogScript } from "./question-dialog-script.ts";
import { selfUpdate } from "./self-update.ts";
import { SessionsSection } from "./sessions-section.ts";
import { telegramSwitchScript } from "./telegram-switch-script.ts";
import { TimeText } from "./time-text.ts";
import type { TimelineAnswer } from "./timeline-answer.ts";
import type { TimelineChoice } from "./timeline-choice.ts";
import { TimelineSection } from "./timeline-section.ts";
import { WaitingQuestionsData } from "./waiting-questions-data.ts";
import { WorkSection } from "./work-section.ts";

// Claude Code sends its reports about every 5 seconds, so asking more often
// would show nothing sooner.
export const UPDATE_INTERVAL = Temporal.Duration.from({ seconds: 5 });

// The portal answers this page in well under a second, so 10 seconds with no
// answer is a portal that does not answer.
export const ASK_LIMIT = Temporal.Duration.from({ seconds: 10 });

// The portal's turn of Telegram waits up to 10 seconds for Telegram and does
// its own work besides.
export const SWITCH_CALL_LIMIT = Temporal.Duration.from({ seconds: 20 });

// The switch's limit: an answer to a question waits on nothing, so the limit
// is only a ceiling for it.
export const ANSWER_CALL_LIMIT = SWITCH_CALL_LIMIT;

// What the Activity page is made from: the two answers, and what the human
// chose on the timeline's switches.
export type ActivityViewAnswers = {
	readonly activity: ActivityAnswer;
	readonly timeline: TimelineAnswer;
	readonly chosen: TimelineChoice;
};

// The Activity page of a project: what is happening in it now, made from what
// its activity and timeline addresses answer, and what the human chose on the
// timeline's switches.
export class ActivityView {
	readonly #project: ProjectIdentity;
	readonly #answer: ActivityAnswer;
	readonly #timeline: TimelineAnswer;
	readonly #chosen: TimelineChoice;
	readonly #timeZone: string;
	readonly #times: TimeText;

	constructor(
		project: ProjectIdentity,
		answers: ActivityViewAnswers,
		timeZone: string,
	) {
		this.#project = project;
		this.#answer = answers.activity;
		this.#timeline = answers.timeline;
		this.#chosen = answers.chosen;
		this.#timeZone = timeZone;
		this.#times = new TimeText(timeZone, answers.activity.asOf);
	}

	render(): Html {
		return framedPage({
			title: `${this.#project.key} Activity`,
			beforeMain: html`${selfUpdate(UPDATE_INTERVAL, ASK_LIMIT)}
${telegramSwitchScript(SWITCH_CALL_LIMIT)}
${questionDialog(this.#project.key)}
${questionDialogScript(ANSWER_CALL_LIMIT)}`,
			mainClass: "wide",
			main: this.#main(),
		});
	}

	#main(): Html {
		const { telegram, sessions, deadSessions, feed, asOf, questions } =
			this.#answer;
		const { key } = this.#project;
		const sessionsSection = new SessionsSection(this.#times, key);
		const head = new ActivityHead(this.#times, this.#project, UPDATE_INTERVAL);
		return html`${head.render({ asOf, telegram })}
${new TimelineSection(key, this.#timeZone).render(this.#timeline, this.#chosen)}
${new WorkSection(this.#times, key).render(this.#answer)}
${sessionsSection.render(sessions, deadSessions)}
${new FeedSection(this.#times, key).render(feed)}
${new WaitingQuestionsData(this.#times).render(questions)}`;
	}
}
