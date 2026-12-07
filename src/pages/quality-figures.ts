import { lengthText } from "../length-text.ts";
import { moneyOf } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import { tile } from "./item-figures.ts";
import { nounText } from "./quality-text.ts";
import { countText, tokensFigure } from "./tokens-figure.ts";
import type { TotalsAnswer } from "./totals-answer.ts";

// The seven tiles under the head: a large number over its words.
export function qualityFigures(answer: TotalsAnswer): Html {
	const { usage, time, itemsDone, defectsFound, faultsCaught } = answer;
	return html`<div class="tiles">
${tile(tokensFigure(usage), "tokens")}${tile(moneyOf(usage), "cost (estimate)")}${tile(lengthText(time.workingMs), "working time")}${tile(lengthText(time.waitingMs), "waiting")}${countTile(itemsDone, "work item done", "work items done")}${countTile(defectsFound, "defect found", "defects found")}${countTile(faultsCaught, "fault caught", "faults caught")}</div>`;
}

function countTile(count: number, one: string, many: string): Html {
	return tile(countText(count), nounText(count, one, many));
}
