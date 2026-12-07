import { lengthText } from "../length-text.ts";
import { moneyText } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import {
	mixedCountLine,
	modelAndEffortCell,
	numberCell,
	perItemLine,
} from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { NO_DATA, perItemText } from "./quality-text.ts";
import { tokenCountOf } from "./token-count.ts";
import { countText } from "./tokens-figure.ts";
import type { WorkItemRowAnswer } from "./totals-answer.ts";
import { kindPillCell } from "./work-item-pills.ts";

const PLAN: SectionPlan = {
	heading: "By kind of work, model and effort",
	emptyLine: "No work item was marked done in this period.",
	columns: [
		{ name: "Kind" },
		{ name: "Model and effort" },
		{ name: "Items done", isNumber: true },
		{ name: "Tokens", isNumber: true },
		{ name: "Money (estimate)", isNumber: true },
		{ name: "Working time", isNumber: true },
		{ name: "Elapsed, per item", isNumber: true },
		{ name: "Defects caused", isNumber: true },
	],
};

// The work items done, by kind, model and effort, each figure with its
// average for one item.
export function workKindSection(rows: readonly WorkItemRowAnswer[]): Html {
	return tableSection(PLAN, rows.map(rowOf));
}

function rowOf(work: WorkItemRowAnswer): Html {
	return row([
		kindPillCell(work.kind),
		modelAndEffortCell(work, mixedCountLine(work.mixedItems)),
		numberCell(countText(work.itemsDone)),
		numberCell(tokensText(work)),
		numberCell(moneyCellText(work)),
		numberCell(workingTimeText(work)),
		numberCell(elapsedPerItemText(work)),
		numberCell(defectsCausedText(work)),
	]);
}

function tokensText(work: WorkItemRowAnswer): Html {
	const tokens = tokenCountOf(work);
	if (tokens === 0) {
		return NO_DATA;
	}
	const average = perItemLine(work.itemsDone, () =>
		countText(Math.round(tokens / work.itemsDone)),
	);
	return html`${countText(tokens)}${average}`;
}

// Money is missing when the tokens are.
function moneyCellText(work: WorkItemRowAnswer): Html {
	if (tokenCountOf(work) === 0) {
		return NO_DATA;
	}
	const average = perItemLine(work.itemsDone, () =>
		moneyText(work.costUsd / work.itemsDone),
	);
	return html`${moneyText(work.costUsd)}${average}`;
}

function workingTimeText(work: WorkItemRowAnswer): Html {
	if (work.workingMs === 0) {
		return NO_DATA;
	}
	const average = perItemLine(work.itemsDone, () =>
		lengthText(work.workingMs / work.itemsDone),
	);
	return html`${lengthText(work.workingMs)}${average}`;
}

// Empty for no work item done, a case the answer cannot give.
function elapsedPerItemText({
	elapsedMs,
	itemsDone,
}: WorkItemRowAnswer): string {
	return itemsDone === 0 ? "" : lengthText(elapsedMs / itemsDone);
}

function defectsCausedText(work: WorkItemRowAnswer): Html {
	const average = perItemLine(work.itemsDone, () =>
		perItemText(work.defectsCaused, work.itemsDone),
	);
	return html`${countText(work.defectsCaused)}${average}`;
}
