import { type Html, html } from "./html.ts";
import { whoColour, whoMark } from "./marks.ts";
import { findingSideCell, numberCell, whoCell } from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { countText } from "./tokens-figure.ts";
import type { FaultsByRowAnswer } from "./totals-answer.ts";

// So that a small share shows.
const MIN_SEGMENT = "3px";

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
	return tableSection(PLAN, faultsBy.map(rowOf), "fit");
}

function rowOf(faults: FaultsByRowAnswer): Html {
	return row([
		whoCell(faults.countsAgainst),
		findingSideCell(faults.countsAgainst, faults),
		numberCell(countText(faults.faultsCaught), faults.faultsCaught),
		foundByCell(faults.foundBy),
	]);
}

type Finder = FaultsByRowAnswer["foundBy"][number];

// One line: a bar cut by each finder's share of the faults, in the colour of
// its mark, then each finder's mark with its count.
function foundByCell(finders: readonly Finder[]): Html {
	const segments = finders.map(segmentOf);
	const chips = finders.map(
		({ name, count }) =>
			html`<span class="fb-chip">${whoMark(name)} ${countText(count)}</span>`,
	);
	return html`<td class="found-by"><span class="fb-bar">${segments}</span><span class="fb-chips">${chips}</span></td>`;
}

// The share is the count, as the segments grow in proportion.
function segmentOf({ name, count }: Finder): Html {
	return html`<span class="fb-seg ${whoColour(name)}" style="flex: ${count} 0 ${MIN_SEGMENT}" title="${name}: ${countText(count)}"></span>`;
}
