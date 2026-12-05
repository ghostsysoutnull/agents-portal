import type { RunAnswer, UsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

// The runs of a session, one row each, in the order the answer has them.
export class RunsTable {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(runs: readonly RunAnswer[]): Html {
		return html`<table>
<thead><tr><th>Run</th><th>Started</th><th>Running or finished</th><th>Model and effort</th><th>Last report</th><th>Last tool run</th><th class="number">Tokens</th></tr></thead>
<tbody>${runs.map((run) => this.#row(run))}</tbody>
</table>`;
	}

	#row(run: RunAnswer): Html {
		return html`<tr><td>${runName(run)}</td><td class="time">${this.#times.clockTime(run.startedAt)}</td><td>${this.#state(run)}</td>${this.#reportCells(run)}</tr>
`;
	}

	#state({ finishedAt }: RunAnswer): string {
		return finishedAt === undefined
			? "running"
			: `finished ${this.#times.clockTime(finishedAt)}`;
	}

	// What the run's reports say. Without a report there is no data, which is
	// not the same as none.
	#reportCells(run: RunAnswer): Html {
		const { lastReportAt, usage } = run;
		if (lastReportAt === undefined) {
			return html`<td class="muted" colspan="4">no data</td>`;
		}
		return html`<td>${modelsAndEfforts(usage)}</td><td class="time">${this.#times.ago(lastReportAt)}</td><td>${this.#lastToolRun(run)}</td><td class="number">${tokensFigure(usage)}</td>`;
	}

	// Such as "Bash, 12 s ago": the reports say which tool ran, not what it did.
	#lastToolRun({ lastToolRun }: RunAnswer): string {
		return lastToolRun === undefined
			? "none"
			: `${lastToolRun.tool}, ${this.#times.ago(lastToolRun.madeAt)}`;
	}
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
