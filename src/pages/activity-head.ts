import type { ActivityAnswer } from "./activity-answer.ts";
import { clockHtml } from "./clock-html.ts";
import { type Html, html } from "./html.ts";
import { pagesRow } from "./pages-row.ts";
import { projectPath } from "./project-paths.ts";
import { TelegramLine } from "./telegram-line.ts";
import type { TimeText } from "./time-text.ts";

export type ProjectIdentity = { readonly key: string; readonly name: string };

// The head of the Activity page, which stays at the top of the window: the row
// of links, the project and the page, then when the page was last updated, or since when
// the portal has not answered, and the line of Telegram.
export class ActivityHead {
	readonly #times: TimeText;
	readonly #project: ProjectIdentity;
	readonly #interval: Temporal.Duration;
	readonly #telegramLine: TelegramLine;

	constructor(
		times: TimeText,
		project: ProjectIdentity,
		interval: Temporal.Duration,
	) {
		this.#times = times;
		this.#project = project;
		this.#interval = interval;
		this.#telegramLine = new TelegramLine(times, project.key);
	}

	render({ asOf, telegram }: Pick<ActivityAnswer, "asOf" | "telegram">): Html {
		const { key, name } = this.#project;
		return html`<header class="page-head">
${pagesRow({ project: key, marked: "activity" })}
<h1><a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span> <span class="sep">/</span> Activity</h1>
<div class="status">
${this.#liveLine(asOf)}
${this.#notAnsweringLine()}
${this.#telegramLine.render(telegram)}
</div>
</header>`;
	}

	#liveLine(asOf: string): Html {
		const seconds = this.#interval.total("seconds");
		return html`<div class="freshness live" title="The page updates itself every ${seconds} seconds."><span class="dot"></span> <span class="word">Live</span> ${clockHtml(this.#times.clockTime(asOf), "time")}</div>`;
	}

	// Hidden until the script of selfUpdate() finds the portal not answering,
	// and gives it the time of the last update it got.
	#notAnsweringLine(): Html {
		const seconds = this.#interval.total("seconds");
		return html`<div class="freshness down" title="The page keeps asking every ${seconds} seconds." hidden><span class="dot"></span> The portal has not answered since <span class="clock"></span>, showing what it last got</div>`;
	}
}
