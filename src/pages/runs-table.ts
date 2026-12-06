import type { RunAnswer, UsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { lengthBetween } from "./length-text.ts";
import { runningMark } from "./marks.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { moneyOf } from "./money-text.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

// The runs of a session, one row each, in the order the answer has them:
// those running in a table, and the finished ones folded under their count.
export class RunsTable {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(session: number, runs: readonly RunAnswer[]): Html {
		const running = runs.filter(isRunning);
		const finished = runs.filter((run) => !isRunning(run));
		return html`${running.length === 0 ? "" : this.#table(running)}
${this.#finishedFold(session, finished)}`;
	}

	// Its id stays the same from one update of the page to the next, so that
	// the update can keep it open. With no finished run there is no fold.
	#finishedFold(session: number, finished: readonly RunAnswer[]): Html {
		if (finished.length === 0) {
			return html``;
		}
		return html`<details id="finished-runs-of-session-${session}">
<summary>${finishedCountText(finished.length)}</summary>
${this.#table(finished)}
</details>`;
	}

	#table(runs: readonly RunAnswer[]): Html {
		return html`<table>
<thead><tr><th>Run</th><th>Started</th><th>Running or finished</th><th>Model and effort</th><th>Last report</th><th>Last tool run</th><th class="number">Tokens</th><th class="number">Money (estimate)</th></tr></thead>
<tbody>${runs.map((run) => this.#row(run))}</tbody>
</table>`;
	}

	#row(run: RunAnswer): Html {
		return html`<tr><td>${runName(run)}</td><td class="time">${this.#times.clockTime(run.startedAt)}</td><td>${this.#state(run)}</td>${this.#reportCells(run)}</tr>
`;
	}

	// Such as "running for 44 min", or "finished 10:24:23, ran 4 min".
	#state({ startedAt, finishedAt }: RunAnswer): Html | string {
		return finishedAt === undefined
			? html`${runningMark()} for ${this.#times.elapsedSince(startedAt)}`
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

function isRunning(run: RunAnswer): boolean {
	return run.finishedAt === undefined;
}

// Such as "9 finished runs", or "1 finished run".
function finishedCountText(count: number): string {
	return count === 1 ? "1 finished run" : `${count} finished runs`;
}

function runName({ subAgentId, subAgentType }: RunAnswer): string {
	if (subAgentId === undefined) {
		return "main agent";
	}
	return subAgentType ?? "sub-agent";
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
