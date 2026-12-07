import { totalMoneyText } from "./cost-section.ts";
import { type Html, html } from "./html.ts";
import type { FindingAnswer, ItemAnswer } from "./item-answer.ts";
import { elapsedText, workingTimeText } from "./item-time-section.ts";
import { moneyOf } from "./money-text.ts";

type FiguresOfWorkItem = Pick<
	ItemAnswer,
	"time" | "claims" | "runs" | "findings" | "rework"
>;

// The tiles under the title: working time, elapsed, cost, faults and rework,
// each a large number over its words. A work item never claimed has none.
export function itemFigures(answer: FiguresOfWorkItem): Html {
	if (answer.claims.length === 0) {
		return html``;
	}
	const elapsed = elapsedText(answer);
	const { usage } = answer.rework;
	const figures = [
		tile(workingTimeText(answer), "working time"),
		...(elapsed === undefined ? [] : [tile(elapsed, "elapsed")]),
		tile(totalMoneyText(answer.runs), "cost (estimate)"),
		faultsFigure(answer.findings),
		...(usage.length === 0
			? []
			: [tile(moneyOf(usage), "rework, at least (estimate)")]),
	];
	return html`<div class="tiles">${figures}</div>`;
}

// The findings that count against someone: a rejected one and one for later
// do not. Red when there is one.
function faultsFigure(findings: readonly FindingAnswer[]): Html {
	const faults = findings.filter(
		(finding) => finding.countsAgainst !== undefined,
	).length;
	const words = faults === 1 ? "fault found" : "faults found";
	return faults === 0
		? tile(String(faults), words)
		: tile(html`<span class="red">${faults}</span>`, words);
}

function tile(number: Html | string, words: string): Html {
	return html`<div class="tile"><span class="figure-number">${number}</span> <span class="muted">${words}</span></div>`;
}

// The row of figures under the head of the Quality page.
export function figure(number: Html | string, words: string): Html {
	return html`<div class="item-figure"><span class="figure-number">${number}</span> <span class="muted">${words}</span></div>
`;
}
