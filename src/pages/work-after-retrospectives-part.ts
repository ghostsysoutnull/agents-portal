import { lengthText } from "../length-text.ts";
import { moneyText } from "../money-text.ts";
import { rateText } from "../retrospective-words.ts";
import { sum } from "../sum.ts";
import { type Html, html } from "./html.ts";
import { cell, mutedLine, numberCell } from "./quality-cells.ts";
import { type Column, row, subHead, tableOf } from "./quality-table.ts";
import { NO_DATA } from "./quality-text.ts";
import { retrospectiveLink } from "./retrospective-link.ts";
import type {
	PeriodRetrospectiveAnswer,
	RetrospectivePeriodAnswer,
	SuggestionCountsAnswer,
} from "./retrospective-periods-answer.ts";
import { type SortValue, sortAttribute } from "./sort-value.ts";
import { countText } from "./tokens-figure.ts";

const HEADING = "Work after each retrospective";
const PERIOD_LINE =
	"Each row holds the work items finished after that retrospective started and before the next one did, with their figures as they are now.";
const NO_WORK_ITEM = "no work item";

const COLUMNS: readonly Column[] = [
	{ name: "Work finished", mayWrap: true },
	{ name: "Work items", isNumber: true, mayWrap: true },
	{ name: "Money for each (estimate)", isNumber: true, mayWrap: true },
	{ name: "Working time for each", isNumber: true, mayWrap: true },
	{ name: "Faults caught for each", isNumber: true, mayWrap: true },
	{ name: "Faults the human found for each", isNumber: true, mayWrap: true },
	{ name: "Defects caused", isNumber: true, mayWrap: true },
	{
		name: "The retrospective's own cost (estimate)",
		isNumber: true,
		mayWrap: true,
	},
	{ name: "Its suggestions", mayWrap: true },
];

// The words of each count of suggestions, in the order they are written.
const SUGGESTION_WORDS: readonly (readonly [
	keyof SuggestionCountsAnswer,
	string,
])[] = [
	["made", "made"],
	["inEffect", "in effect"],
	["helped", "helped"],
	["withdrawn", "withdrawn"],
];

// The part of the section Retrospectives on the work finished before the
// first retrospective and after each one, a row for each, in their order.
// Nothing of it with no retrospective, not even its line break. The page
// divides the sums, and judges no figure.
export function workAfterRetrospectivesPart(
	periods: readonly RetrospectivePeriodAnswer[],
	project: string,
): Html {
	if (periods.length === 0) {
		return html``;
	}
	const rows = periods.map((period, index) =>
		periodRow(period, {
			project,
			isSoFar: index > 0 && index === periods.length - 1,
		}),
	);
	return html`
${subHead(HEADING)}
<p class="muted">${PERIOD_LINE}</p>
${tableOf(COLUMNS, rows)}`;
}

// Where a row stands: the newest of several runs to now.
type RowPlace = {
	readonly project: string;
	readonly isSoFar: boolean;
};

function periodRow(period: RetrospectivePeriodAnswer, place: RowPlace): Html {
	const { workItems, costUsd, workingMs, retrospective } = period;
	return row([
		workFinishedCell(retrospective, place),
		numberCell(countText(workItems), workItems),
		eachWithDataCell(period, { total: costUsd, write: moneyText }),
		eachWithDataCell(period, { total: workingMs, write: lengthText }),
		rateCell(period.faultsCaught, workItems),
		rateCell(period.faultsByHuman, workItems),
		numberCell(countText(period.defectsCaused), period.defectsCaused),
		...retrospectiveCells(retrospective),
	]);
}

// "before retrospective 1", or "after retrospective 3" with the number linked,
// and "so far" under the newest of several. It does not wrap.
function workFinishedCell(
	retrospective: PeriodRetrospectiveAnswer | undefined,
	{ project, isSoFar }: RowPlace,
): Html {
	if (retrospective === undefined) {
		return unwrappedCell("before retrospective 1", 0);
	}
	const { number } = retrospective;
	const soFar = isSoFar ? mutedLine("so far") : html``;
	return unwrappedCell(
		html`after retrospective ${retrospectiveLink(project, number)}${soFar}`,
		number,
	);
}

function unwrappedCell(content: Html | string, sort: SortValue): Html {
	return html`<td style="white-space:nowrap"${sortAttribute(sort)}>${content}</td>`;
}

// A sum and how it is written once it is divided.
type Total = {
	readonly total: number;
	readonly write: (each: number) => string;
};

// The total divided by the work items with usage, with how many those are
// under it when some have none.
function eachWithDataCell(
	{ workItems, withUsage }: RetrospectivePeriodAnswer,
	{ total, write }: Total,
): Html {
	if (workItems === 0) {
		return numberCell(NO_WORK_ITEM);
	}
	if (withUsage === 0) {
		return numberCell(NO_DATA);
	}
	const each = total / withUsage;
	const withData =
		withUsage < workItems
			? mutedLine(`on ${countText(withUsage)} with data`)
			: html``;
	return numberCell(html`${write(each)}${withData}`, each);
}

// Such as "8.6", as a suggestion's rate is written.
function rateCell(faults: number, workItems: number): Html {
	if (workItems === 0) {
		return numberCell(NO_WORK_ITEM);
	}
	return numberCell(rateText(faults, workItems), faults / workItems);
}

// Empty for the work before the first retrospective.
function retrospectiveCells(retrospective?: PeriodRetrospectiveAnswer): Html[] {
	if (retrospective === undefined) {
		return [cell(""), cell("")];
	}
	return [ownCostCell(retrospective), suggestionsCell(retrospective)];
}

// The money of its work item, and its working time under it.
function ownCostCell({ costUsd, workingMs }: PeriodRetrospectiveAnswer): Html {
	if (costUsd === undefined || workingMs === undefined) {
		return numberCell(NO_DATA);
	}
	const working = mutedLine(`${lengthText(workingMs)} working`);
	return numberCell(html`${moneyText(costUsd)}${working}`, costUsd);
}

// Such as "1 in effect, 2 withdrawn", or "none", ordered by how many it made.
function suggestionsCell({ suggestions }: PeriodRetrospectiveAnswer): Html {
	const words = SUGGESTION_WORDS.filter(([key]) => suggestions[key] > 0).map(
		([key, state]) => `${countText(suggestions[key])} ${state}`,
	);
	const made = sum(SUGGESTION_WORDS.map(([key]) => suggestions[key]));
	return cell(words.length === 0 ? "none" : words.join(", "), made);
}
