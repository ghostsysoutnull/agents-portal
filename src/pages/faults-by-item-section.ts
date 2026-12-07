import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import {
	cell,
	mutedLine,
	numberCell,
	timeCell,
	wideCell,
} from "./quality-cells.ts";
import {
	type Column,
	row,
	type SectionPlan,
	tableSection,
} from "./quality-table.ts";
import { countedText } from "./quality-text.ts";
import type { TimeText } from "./time-text.ts";
import { countText } from "./tokens-figure.ts";
import type { FaultsByItemRowAnswer } from "./totals-answer.ts";
import { workItemLink } from "./work-item-link.ts";
import { statusPillCell } from "./work-item-pills.ts";

const MAIN = "main";
const EMPTY_LINE =
	"No fault was caught and no finding was rejected in this period.";

const LEADING_COLUMNS: readonly Column[] = [
	{ name: "Id" },
	{ name: "Title" },
	{ name: "Done" },
];
const REJECTED_COLUMN: Column = {
	name: "Findings rejected",
	isNumber: true,
};

// The faults caught for each work item in the order of the answer, against
// main and against each other name, and the findings rejected, with the sums
// of the rows in a last row.
export class FaultsByItemSection {
	readonly #project: string;
	readonly #times: TimeText;

	constructor(project: string, times: TimeText) {
		this.#project = project;
		this.#times = times;
	}

	render(items: readonly FaultsByItemRowAnswer[]): Html {
		const names = namesIn(items);
		const plan: SectionPlan = {
			heading: "Faults by work item",
			emptyLine: EMPTY_LINE,
			columns: [
				...LEADING_COLUMNS,
				...names.map((name) => ({
					name: whoMark(name),
					isNumber: true as const,
				})),
				REJECTED_COLUMN,
			],
		};
		const rows = items.map((item) => this.#row(item, names));
		return tableSection(plan, [...rows, ...sumsRow(items, names)]);
	}

	#row(item: FaultsByItemRowAnswer, names: readonly string[]): Html {
		return row([
			cell(workItemLink(this.#project, item.id)),
			wideCell(html`${item.title}${beforeLine(item.findingsBefore)}`),
			this.#doneCell(item),
			...names.map((name) => numberCell(countText(faultsAgainst(item, name)))),
			numberCell(countText(item.findingsRejected)),
		]);
	}

	#doneCell({ doneAt, status }: FaultsByItemRowAnswer): Html {
		return doneAt === undefined
			? statusPillCell(status)
			: timeCell(this.#times.clockTime(doneAt));
	}
}

// Main, always, and then each other name of any row, as text is ordered.
function namesIn(items: readonly FaultsByItemRowAnswer[]): string[] {
	const others = new Set(
		items.flatMap(({ faults }) => faults.map(({ name }) => name)),
	);
	others.delete(MAIN);
	return [MAIN, ...[...others].sort()];
}

function faultsAgainst(item: FaultsByItemRowAnswer, name: string): number {
	return item.faults.find((fault) => fault.name === name)?.count ?? 0;
}

// "1 more finding before this period", or nothing for none.
function beforeLine(findingsBefore: number): Html {
	return findingsBefore === 0
		? html``
		: mutedLine(
				`${countedText(findingsBefore, "more finding", "more findings")} before this period`,
			);
}

// The last row: how many rows, and the sum of each column of a count. Nothing
// for no row.
function sumsRow(
	items: readonly FaultsByItemRowAnswer[],
	names: readonly string[],
): Html[] {
	if (items.length === 0) {
		return [];
	}
	const rejected = items.reduce((sum, item) => sum + item.findingsRejected, 0);
	return [
		row([
			cell("All"),
			cell(countedText(items.length, "work item", "work items")),
			cell(""),
			...names.map((name) => numberCell(countText(faultsSum(items, name)))),
			numberCell(countText(rejected)),
		]),
	];
}

function faultsSum(
	items: readonly FaultsByItemRowAnswer[],
	name: string,
): number {
	return items.reduce((sum, item) => sum + faultsAgainst(item, name), 0);
}
