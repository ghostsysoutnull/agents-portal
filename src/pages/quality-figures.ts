import { type Html, html } from "./html.ts";
import { figure } from "./item-figures.ts";
import { lengthText } from "./length-text.ts";
import { moneyOf } from "./money-text.ts";
import { nounText } from "./quality-text.ts";
import { countText, tokensFigure } from "./tokens-figure.ts";
import type { TotalsAnswer } from "./totals-answer.ts";

// The row of seven figures under the head: a large number over its words.
export function qualityFigures(answer: TotalsAnswer): Html {
	const { usage, time, itemsDone, defectsFound, faultsCaught } = answer;
	return html`<div class="item-figures quality-figures">
${figure(tokensFigure(usage), "tokens")}${figure(moneyOf(usage), "cost (estimate)")}${figure(lengthText(time.workingMs), "working time")}${figure(lengthText(time.waitingMs), "waiting")}${countFigure(itemsDone, "work item done", "work items done")}${countFigure(defectsFound, "defect found", "defects found")}${countFigure(faultsCaught, "fault caught", "faults caught")}</div>`;
}

function countFigure(count: number, one: string, many: string): Html {
	return figure(countText(count), nounText(count, one, many));
}
