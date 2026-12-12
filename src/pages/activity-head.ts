import type { ActivityAnswer } from "./activity-answer.ts";
import { FreshnessLines } from "./freshness-lines.ts";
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
	readonly #project: ProjectIdentity;
	readonly #freshnessLines: FreshnessLines;
	readonly #telegramLine: TelegramLine;

	constructor(
		times: TimeText,
		project: ProjectIdentity,
		interval: Temporal.Duration,
	) {
		this.#project = project;
		this.#freshnessLines = new FreshnessLines(times, interval);
		this.#telegramLine = new TelegramLine(times, project.key);
	}

	render({ asOf, telegram }: Pick<ActivityAnswer, "asOf" | "telegram">): Html {
		const { key, name } = this.#project;
		return html`<header class="page-head">
${pagesRow({ project: key, marked: "activity" })}
<h1><a href="${projectPath(key)}">${name}</a> <span class="key">${key}</span> <span class="sep">/</span> Activity</h1>
<div class="status">
${this.#freshnessLines.render(asOf)}
${this.#telegramLine.render(telegram)}
</div>
</header>`;
	}
}
