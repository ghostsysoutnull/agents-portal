import { type Html, html } from "./html.ts";
import type {
	ItemAnswer,
	PricedUsageTotal,
	RunOnWorkItem,
} from "./item-answer.ts";
import { lengthText } from "./length-text.ts";
import { modelAndEffortText } from "./model-and-effort-text.ts";
import { moneyOf } from "./money-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

// The full mix of what was spent on a work item: one row for each run, in the
// order of the answer, and the total. The total has no working time: two runs
// may work at once, so the work item's working time is the one under Time.
export function costSection({
	runs,
	claims,
}: Pick<ItemAnswer, "runs" | "claims">): Html {
	if (runs.length === 0) {
		const missing = claims.length === 0 ? "Never claimed." : "No data.";
		return html`<h2>Cost</h2>
<p class="muted">${missing}</p>`;
	}
	return html`<h2>Cost</h2>
${costTable(runs)}`;
}

function costTable(runs: readonly RunOnWorkItem[]): Html {
	const usage = runs.flatMap((run) => run.usage);
	return html`<table>
<thead><tr><th>Session</th><th>Run</th><th>Model and effort</th><th class="number">Tokens</th><th class="number">Money (estimate)</th><th class="number">Working time</th></tr></thead>
<tbody>${runs.map(runRow)}
<tr><th colspan="3">Total</th><td class="number">${tokensFigure(usage)}</td><td class="number">${moneyOf(usage)}</td><td></td></tr>
</tbody>
</table>`;
}

// A run that used several models or efforts has a line for each.
function runRow(run: RunOnWorkItem): Html {
	const { usage } = run;
	return html`<tr><td>${run.session}</td><td>${runName(run)}</td><td>${usage.map(modelAndEffortLine)}</td><td class="number">${usage.map(tokensLine)}</td><td class="number">${usage.map(moneyLine)}</td><td class="number">${lengthText(run.workingMs)}</td></tr>
`;
}

function runName({ subAgentId, subAgentType }: RunOnWorkItem): string {
	if (subAgentId === undefined) {
		return "main";
	}
	return subAgentType ?? "sub-agent";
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
