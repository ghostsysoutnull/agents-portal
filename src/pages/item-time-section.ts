import { lengthText } from "../length-text.ts";
import { ClaimsBar } from "./claims-bar.ts";
import { ClaimsTable } from "./claims-table.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { panel } from "./panel.ts";
import type { TimeText } from "./time-text.ts";

type TimeOfWorkItem = Pick<ItemAnswer, "time" | "runs">;

// A work item's working time, waiting, and elapsed time once it is done, then
// its claims, as a bar and as a table. Without runs there is no data, which is
// not the same as none.
export class ItemTimeSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(answer: ItemAnswer): Html {
		if (answer.claims.length === 0) {
			return panel(html`Time`, html`<p class="muted">Never claimed.</p>`);
		}
		return panel(
			html`Time`,
			html`${timeLine(answer)}
${new ClaimsBar(this.#times).render(answer)}${new ClaimsTable(this.#times, this.#project).render(answer.claims)}`,
		);
	}
}

function timeLine(answer: TimeOfWorkItem): Html {
	const elapsed = elapsedText(answer);
	const elapsedSentence =
		elapsed === undefined ? html`` : html` Elapsed: ${elapsed}.`;
	return html`<p>Working time: ${workingTimeText(answer)}. Waiting: ${waitingText(answer)}.${elapsedSentence}</p>`;
}

export function workingTimeText({ time, runs }: TimeOfWorkItem): string {
	return runs.length === 0 ? "no data" : lengthText(time.workingMs);
}

function waitingText({ time, runs }: TimeOfWorkItem): string {
	return runs.length === 0 ? "no data" : lengthText(time.waitingMs);
}

// Only once the work item is done.
export function elapsedText({ time }: TimeOfWorkItem): string | undefined {
	return time.elapsedMs === undefined ? undefined : lengthText(time.elapsedMs);
}
