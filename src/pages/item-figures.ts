import { totalMoneyText } from "./cost-section.ts";
import { type Html, html } from "./html.ts";
import type { FindingAnswer, ItemAnswer } from "./item-answer.ts";
import { elapsedText, workingTimeText } from "./item-time-section.ts";
import { moneyOf } from "./money-text.ts";

type FiguresOfWorkItem = Pick<
	ItemAnswer,
	"time" | "claims" | "runs" | "findings" | "rework"
>;

// The row under the head: working time, elapsed, cost, faults and rework,
// each a large number over its words. A work item never claimed has none.
export function itemFigures(answer: FiguresOfWorkItem): Html {
	if (answer.claims.length === 0) {
		return html``;
	}
	const elapsed = elapsedText(answer);
	const { usage } = answer.rework;
	const figures = [
		figure(workingTimeText(answer), "working time"),
		...(elapsed === undefined ? [] : [figure(elapsed, "elapsed")]),
		figure(totalMoneyText(answer.runs), "cost (estimate)"),
		faultsFigure(answer.findings),
		...(usage.length === 0
			? []
			: [figure(moneyOf(usage), "rework, at least (estimate)")]),
	];
	return html`<div class="item-figures">
${figures}</div>`;
}

// The findings that count against someone: a rejected one and one for later
// do not. Red when there is one.
function faultsFigure(findings: readonly FindingAnswer[]): Html {
	const faults = findings.filter(
		(finding) => finding.countsAgainst !== undefined,
	).length;
	const words = faults === 1 ? "fault found" : "faults found";
	return faults === 0
		? figure(String(faults), words)
		: figure(html`<span class="red">${faults}</span>`, words);
}

export function figure(number: Html | string, words: string): Html {
	return html`<div class="item-figure"><span class="figure-number">${number}</span> <span class="muted">${words}</span></div>
`;
}
