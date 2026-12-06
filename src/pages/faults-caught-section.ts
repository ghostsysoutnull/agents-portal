import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import { cell, findingSideCell, numberCell, whoCell } from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { countText } from "./tokens-figure.ts";
import type { FaultsByRowAnswer } from "./totals-answer.ts";

const PLAN: SectionPlan = {
	heading: "Faults caught",
	emptyLine: "No fault was caught in this period.",
	columns: [
		{ name: "Counts against" },
		{ name: "Model and effort" },
		{ name: "Faults caught", isNumber: true },
		{ name: "Found by" },
	],
};

// Whose work the faults were in, in the order of the answer.
export function faultsCaughtSection(
	faultsBy: readonly FaultsByRowAnswer[],
): Html {
	return tableSection(PLAN, faultsBy.map(rowOf));
}

function rowOf(faults: FaultsByRowAnswer): Html {
	return row([
		whoCell(faults.countsAgainst),
		findingSideCell(faults.countsAgainst, faults),
		numberCell(countText(faults.faultsCaught)),
		cell(html`${faults.foundBy.map(foundByLine)}`),
	]);
}

function foundByLine({
	name,
	count,
}: FaultsByRowAnswer["foundBy"][number]): Html {
	return html`<div>${whoMark(name)} ${countText(count)}</div>`;
}
