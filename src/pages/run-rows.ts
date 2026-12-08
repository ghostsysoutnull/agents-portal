import { lengthBetween } from "../length-text.ts";
import { moneyOf } from "../money-text.ts";
import type { RunAnswer, UsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { runningMark, whoMark } from "./marks.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { runName } from "./run-name.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

// A table of runs as the Activity page and the Session page both write it:
// the head and the rows. A table may add one more column, which the caller
// gives as its head and its cells.
export class RunRows {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	table(rows: readonly Html[], extraHead: Html = html``): Html {
		return html`<table>
<thead><tr><th>Run</th><th>Started</th><th>Running or finished</th><th>Model and effort</th><th>Last report</th><th>Last tool run</th><th class="number">Tokens</th><th class="number">Money (estimate)</th>${extraHead}</tr></thead>
<tbody>${rows}</tbody>
</table>`;
	}

	// The row of a run, with the words for how it stands and the cells the
	// caller adds at its end.
	row(run: RunAnswer, state: Html | string, extraCells: Html = html``): Html {
		return html`<tr><td>${whoMark(runName(run))}</td><td class="time">${this.#times.clockTime(run.startedAt)}</td><td>${state}</td>${this.#reportCells(run)}${extraCells}</tr>
`;
	}

	// Such as "running for 44 min", or "finished 10:24:23, ran 4 min".
	state({ startedAt, startedAgainAt, finishedAt }: RunAnswer): Html | string {
		return finishedAt === undefined
			? html`${runningMark()} for ${this.#times.elapsedSince(startedAgainAt ?? startedAt)}`
			: `finished ${this.#times.clockTime(finishedAt)}, ran ${lengthBetween(startedAt, finishedAt)}`;
	}

	// What the run's reports say. Without a report there is no data, which is
	// not the same as none.
	#reportCells(run: RunAnswer): Html {
		const { lastReportAt, usage } = run;
		if (lastReportAt === undefined) {
			return html`<td class="muted" colspan="5">no data</td>`;
		}
		return html`<td>${modelsAndEfforts(usage)}</td><td class="time">${this.#times.ago(lastReportAt)}</td><td>${this.#lastToolRun(run)}</td><td class="number">${tokensFigure(usage)}</td><td class="number">${moneyOf(usage)}</td>`;
	}

	// Such as "Bash, 12 s ago": the reports say which tool ran, not what it did.
	#lastToolRun({ lastToolRun }: RunAnswer): string {
		return lastToolRun === undefined
			? "none"
			: `${lastToolRun.tool}, ${this.#times.ago(lastToolRun.madeAt)}`;
	}
}

// One line for each model and effort the run used.
function modelsAndEfforts(usage: readonly UsageTotal[]): Html | string {
	if (usage.length === 0) {
		return "none";
	}
	return html`${usage.map(
		({ model, effort }) =>
			html`<div>${modelAndEffortText(model, effort)}</div>`,
	)}`;
}
