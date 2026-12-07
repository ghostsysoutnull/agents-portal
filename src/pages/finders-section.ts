import type { Html } from "./html.ts";
import { findingSideCell, numberCell, whoCell } from "./quality-cells.ts";
import { row, type SectionPlan, tableSection } from "./quality-table.ts";
import { wholePercentText } from "./quality-text.ts";
import { type SortValue, shareValue } from "./sort-value.ts";
import { countText } from "./tokens-figure.ts";
import type { FinderRowAnswer } from "./totals-answer.ts";

const PLAN: SectionPlan = {
	heading: "Finders",
	emptyLine: "Nothing was found in this period.",
	columns: [
		{ name: "Found by" },
		{ name: "Model and effort" },
		{ name: "Faults caught", isNumber: true },
		{ name: "Findings rejected", isNumber: true },
		{ name: "For later", isNumber: true },
		{ name: "Share rejected", isNumber: true },
	],
};

// What each finder found, in the order of the answer.
export function findersSection(finders: readonly FinderRowAnswer[]): Html {
	return tableSection(PLAN, finders.map(rowOf));
}

function rowOf(finder: FinderRowAnswer): Html {
	return row([
		whoCell(finder.foundBy),
		findingSideCell(finder.foundBy, finder),
		numberCell(countText(finder.faultsFound), finder.faultsFound),
		numberCell(countText(finder.findingsRejected), finder.findingsRejected),
		numberCell(countText(finder.findingsForLater), finder.findingsForLater),
		numberCell(shareRejectedText(finder), shareRejectedSort(finder)),
	]);
}

// A finder is right when it finds a fault or a remark for later. Empty for no
// finding, a case the answer cannot give.
function shareRejectedText(finder: FinderRowAnswer): string {
	const findings = findingsOf(finder);
	return findings === 0
		? ""
		: wholePercentText(finder.findingsRejected, findings);
}

function shareRejectedSort(finder: FinderRowAnswer): SortValue {
	const findings = findingsOf(finder);
	return findings === 0
		? undefined
		: shareValue(finder.findingsRejected, findings);
}

function findingsOf({
	faultsFound,
	findingsRejected,
	findingsForLater,
}: FinderRowAnswer): number {
	return faultsFound + findingsForLater + findingsRejected;
}
