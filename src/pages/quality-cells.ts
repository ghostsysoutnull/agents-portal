import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import { NO_DATA } from "./quality-text.ts";
import {
	type SortValue,
	sortAttribute,
	timeValue,
	wordValue,
} from "./sort-value.ts";
import type { ModelAndEffort } from "./totals-answer.ts";

const HUMAN = "human";

// The cells of the Quality page's tables. Figures stand right. Each may be
// given what it is sorted by; with none, it goes last when sorted.
export function cell(content: Html | string, sort?: SortValue): Html {
	return html`<td${sortAttribute(sort)}>${content}</td>`;
}

export function numberCell(content: Html | string, sort?: SortValue): Html {
	return html`<td class="number"${sortAttribute(sort)}>${content}</td>`;
}

// A cell of words that may be long, such as a title, with any lines under it.
export function wideCell(content: Html | string, sort?: SortValue): Html {
	return html`<td class="wide"${sortAttribute(sort)}>${content}</td>`;
}

// A cell of a clock time, sorted by the time it is of.
export function timeCell(clockTime: string, time: string): Html {
	return html`<td class="time"${sortAttribute(timeValue(time))}>${clockTime}</td>`;
}

// Such as "claude-opus-5-5, medium", or "no data" with no model, and under it
// the line that says what is mixed, if there is one.
export function modelAndEffortCell(
	{ model, effort }: ModelAndEffort,
	mixedLine: Html = html``,
): Html {
	const text = model === undefined ? NO_DATA : modelText(model, effort);
	return cell(html`${text}${mixedLine}`, sortWord(model, effort));
}

function sortWord(model?: string, effort?: string): SortValue {
	if (model === undefined) {
		return undefined;
	}
	return wordValue(effort === undefined ? model : `${model}, ${effort}`);
}

// The model's name stays whole: it may break after the comma only.
function modelText(model: string, effort?: string): Html {
	const effortText = effort === undefined ? "" : `, ${effort}`;
	return html`<span class="model">${model}</span>${effortText}`;
}

// Such as "2 mixed", or nothing for none.
export function mixedCountLine(count: number): Html {
	return count === 0 ? html`` : mutedLine(`${count} mixed`);
}

export function mutedLine(text: Html | string): Html {
	return html`<div class="muted">${text}</div>`;
}

// Who, as a mark.
export function whoCell(name: string): Html {
	return cell(whoMark(name), wordValue(name));
}

// The average for one item, under a figure, muted. With no work item done
// there is none, and its text is not worked out.
export function perItemLine(
	itemsDone: number,
	averageText: () => string,
): Html {
	return itemsDone === 0 ? html`` : mutedLine(`${averageText()} per item`);
}

// The model and effort of whoever found a fault or has one counted against
// them. A human has no model, so the cell is empty.
export function findingSideCell(
	name: string,
	side: ModelAndEffort & { readonly mixedFindings: number },
): Html {
	return name === HUMAN
		? cell("")
		: modelAndEffortCell(side, mixedCountLine(side.mixedFindings));
}
