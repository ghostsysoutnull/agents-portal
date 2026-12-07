import { type Html, html } from "./html.ts";
import { cell, numberCell, wideCell } from "./quality-cells.ts";
import {
	bottomRow,
	type Column,
	row,
	subHead,
	tableOf,
} from "./quality-table.ts";
import { countedText } from "./quality-text.ts";
import type {
	FaultKindAnswer,
	UnsortedAnswer,
} from "./retrospectives-answer.ts";
import { wordValue } from "./sort-value.ts";
import { countText } from "./tokens-figure.ts";

const HEADING = "Kinds of fault";
const EMPTY_LINE = "No kind of fault yet.";

const COLUMNS: readonly Column[] = [
	{ name: "Kind" },
	{ name: "What belongs under it" },
	{ name: "Faults caught", isNumber: true },
	{ name: "Findings rejected", isNumber: true },
];

// The part of the section Retrospectives on the kinds of fault: its label,
// the kinds by name with their sums in a last row, and how many findings are
// under no kind.
export function faultKindsPart(
	kinds: readonly FaultKindAnswer[],
	unsorted: UnsortedAnswer,
): Html {
	return html`${subHead(HEADING)}
${kindsTable(kinds)}
<p>Findings under no kind: ${unsortedCountText(unsorted)}.</p>`;
}

// The one table of the page not in the order of its answer, which gives the
// kinds by number.
function kindsTable(kinds: readonly FaultKindAnswer[]): Html {
	if (kinds.length === 0) {
		return html`<p class="muted">${EMPTY_LINE}</p>`;
	}
	const byName = kinds.toSorted(compareNames);
	return tableOf(COLUMNS, [...byName.map(kindRow), sumsRow(kinds)]);
}

// As text is ordered in the answer, one code unit after another: "Reviewer"
// before "developer".
function compareNames(one: FaultKindAnswer, other: FaultKindAnswer): number {
	if (one.name === other.name) {
		return 0;
	}
	return one.name < other.name ? -1 : 1;
}

function kindRow(kind: FaultKindAnswer): Html {
	return row([
		cell(kind.name, wordValue(kind.name)),
		wideCell(kind.belongs, wordValue(kind.belongs)),
		numberCell(countText(kind.faultsCaught), kind.faultsCaught),
		numberCell(countText(kind.findingsRejected), kind.findingsRejected),
	]);
}

function sumsRow(kinds: readonly FaultKindAnswer[]): Html {
	const faults = kinds.reduce((sum, kind) => sum + kind.faultsCaught, 0);
	const rejected = kinds.reduce((sum, kind) => sum + kind.findingsRejected, 0);
	return bottomRow([
		cell("All"),
		cell(countedText(kinds.length, "kind", "kinds")),
		numberCell(countText(faults)),
		numberCell(countText(rejected)),
	]);
}

// The listed findings and the rest together, such as "1,204", or "none".
function unsortedCountText({ findings, rest }: UnsortedAnswer): string {
	const count = findings.length + rest;
	return count === 0 ? "none" : countText(count);
}
