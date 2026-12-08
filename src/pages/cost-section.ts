import { lengthText } from "../length-text.ts";
import { costOf, moneyOf } from "../money-text.ts";
import type { PricedUsageTotal } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer, RunOnWorkItem } from "./item-answer.ts";
import { whoColour, whoMark } from "./marks.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { panel } from "./panel.ts";
import { percentOf } from "./percent.ts";
import { runName } from "./run-name.ts";
import { sessionLink } from "./session-link.ts";
import { tokensFigure } from "./tokens-figure.ts";

// The full mix of what was spent on a work item: one row for each run, in the
// order of the answer, and the total. The total has no working time: two runs
// may work at once, so the work item's working time is the one under Time.
export function costSection(
	project: string,
	{ runs, claims }: Pick<ItemAnswer, "runs" | "claims">,
): Html {
	if (runs.length === 0) {
		const missing = claims.length === 0 ? "Never claimed." : "No data.";
		return panel(html`Cost`, html`<p class="muted">${missing}</p>`);
	}
	return panel(html`Cost`, costTable(project, runs));
}

// The money of all the runs, or "no data" for none.
export function totalMoneyText(runs: readonly RunOnWorkItem[]): string {
	return runs.length === 0 ? "no data" : moneyOf(usageOf(runs));
}

function usageOf(runs: readonly RunOnWorkItem[]): PricedUsageTotal[] {
	return runs.flatMap((run) => run.usage);
}

function costTable(project: string, runs: readonly RunOnWorkItem[]): Html {
	const usage = usageOf(runs);
	const totalCost = costOf(usage);
	return html`<table>
<thead><tr><th>Run</th><th>Session</th><th>Model and effort</th><th class="number">Tokens</th><th class="number">Money (estimate)</th><th>Share</th><th class="number">Working time</th></tr></thead>
<tbody>${runs.map((run) => runRow(project, run, totalCost))}
<tr><th colspan="3">Total</th><td class="number">${tokensFigure(usage)}</td><td class="number">${moneyOf(usage)}</td><td></td><td></td></tr>
</tbody>
</table>`;
}

// A run that used several models or efforts has a line for each, and one
// share.
function runRow(project: string, run: RunOnWorkItem, totalCost: number): Html {
	const { usage } = run;
	const name = runName(run);
	const share =
		totalCost === 0
			? html``
			: shareOf(name, percentOf(costOf(usage), totalCost, 0));
	return html`<tr><td>${whoMark(name)}</td><td>${sessionLink(project, { number: run.session }, String(run.session))}</td><td>${usage.map(modelAndEffortLine)}</td><td class="number">${usage.map(tokensLine)}</td><td class="number">${usage.map(moneyLine)}</td><td class="share">${share}</td><td class="number">${lengthText(run.workingMs)}</td></tr>
`;
}

// In whole percent, a half rounded upward, with a bar filled that far in the
// colour of the run's mark.
function shareOf(name: string, percent: number): Html {
	return html`<span class="bar"><span class="bar-filled ${whoColour(name)}" style="width:${percent}%"></span></span> ${percent}%`;
}

function modelAndEffortLine({ model, effort }: PricedUsageTotal): Html {
	return html`<div>${modelAndEffortText(model, effort)}</div>`;
}

function tokensLine(total: PricedUsageTotal): Html {
	return html`<div>${tokensFigure([total])}</div>`;
}

function moneyLine(total: PricedUsageTotal): Html {
	return html`<div>${moneyOf([total])}</div>`;
}
