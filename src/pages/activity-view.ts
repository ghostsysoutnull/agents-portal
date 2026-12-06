import type { ActivityAnswer } from "./activity-answer.ts";
import { FeedSection } from "./feed-section.ts";
import { projectLinkLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { framedPage } from "./page-frame.ts";
import { selfUpdate } from "./self-update.ts";
import { SessionsSection } from "./sessions-section.ts";
import { TelegramLine } from "./telegram-line.ts";
import { telegramSwitchScript } from "./telegram-switch-script.ts";
import { TimeText } from "./time-text.ts";
import { WorkSection } from "./work-section.ts";

// Claude Code sends its reports about every 5 seconds, so asking more often
// would show nothing sooner.
export const UPDATE_INTERVAL = Temporal.Duration.from({ seconds: 5 });

// The Activity page of a project: what is happening in it now, made from what
// its activity address answers.
export class ActivityView {
	readonly #project: string;
	readonly #answer: ActivityAnswer;
	readonly #times: TimeText;

	constructor(project: string, answer: ActivityAnswer, timeZone: string) {
		this.#project = project;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({
			title: `${this.#project} Activity`,
			beforeMain: html`${selfUpdate(UPDATE_INTERVAL)}
${telegramSwitchScript()}`,
			main: this.#main(),
		});
	}

	#main(): Html {
		const { asOf, telegram, sessions, deadSessions, feed } = this.#answer;
		const sessionsSection = new SessionsSection(this.#times, this.#project);
		return html`${projectLinkLine(this.#project)}
<h1>${this.#project} Activity</h1>
<p class="muted">Updated at <span class="time">${this.#times.clockTime(asOf)}</span>. The page updates itself every ${UPDATE_INTERVAL.total("seconds")} seconds.</p>
${new TelegramLine(this.#times, this.#project).render(telegram)}
${new WorkSection(this.#times, this.#project).render(this.#answer)}
${sessionsSection.renderLive(sessions)}
${sessionsSection.renderDead(deadSessions)}
${new FeedSection(this.#times, this.#project).render(feed)}`;
	}
}
