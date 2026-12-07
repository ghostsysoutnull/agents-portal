import type { WorkItemKind } from "./activity-answer.ts";
import type { ItemRows } from "./group-work-items-table.ts";
import { type Html, html } from "./html.ts";
import type { WorkItemStatus } from "./item-answer.ts";
import { type SortValue, sortAttribute } from "./sort-value.ts";

// The kind and status pills of the work item tables: kind and status as pills,
// each with a symbol before its word, and on each row a strip in the colour of
// its status. The page's styles give each class its colour, and the pills one
// width, except on the Quality page, where each is as wide as its word.

// The colour is named by the class's last part, such as "k-feature" or
// "s-done".
type Pill = { readonly colour: string; readonly symbol: string };

const KIND_PILLS: Readonly<Record<WorkItemKind, Pill>> = {
	feature: { colour: "feature", symbol: "◆" },
	defect: { colour: "defect", symbol: "▲" },
	task: { colour: "task", symbol: "■" },
};

// Archived has no symbol and is grey as open is, so it takes open's colour.
// The Project page's test keeps the word "archived" out of the page's styles.
const STATUS_PILLS: Readonly<Record<WorkItemStatus, Pill>> = {
	done: { colour: "done", symbol: "✓" },
	started: { colour: "started", symbol: "◐" },
	open: { colour: "open", symbol: "○" },
	archived: { colour: "open", symbol: "" },
};

// The names that a column's cell, its pill and its colour classes start with.
type PillColumn = { readonly name: string; readonly colourPrefix: string };

const KIND_COLUMN: PillColumn = { name: "kind", colourPrefix: "k" };
const STATUS_COLUMN: PillColumn = { name: "status", colourPrefix: "s" };

export const PILLED_ROWS: ItemRows = {
	rowTag: stripRowTag,
	kindCell: kindPillCell,
	statusCell: statusPillCell,
};

// The opening tag of a row with a strip in its status's colour.
export function stripRowTag(status: WorkItemStatus): Html {
	return html`<tr class="row-${STATUS_PILLS[status].colour}">`;
}

export function kindPillCell(kind: WorkItemKind, sort?: SortValue): Html {
	return html`<td class="${KIND_COLUMN.name}-cell"${sortAttribute(sort)}>${kindPill(kind)}</td>`;
}

export function statusPillCell(status: WorkItemStatus, sort?: SortValue): Html {
	return html`<td class="${STATUS_COLUMN.name}-cell"${sortAttribute(sort)}>${statusPill(status)}</td>`;
}

export function kindPill(kind: WorkItemKind): Html {
	return pill(KIND_COLUMN, KIND_PILLS[kind], kind);
}

export function statusPill(status: WorkItemStatus): Html {
	return pill(STATUS_COLUMN, STATUS_PILLS[status], status);
}

function pill(
	{ name, colourPrefix }: PillColumn,
	{ colour, symbol }: Pill,
	word: string,
): Html {
	const symbolMark =
		symbol === "" ? html`` : html`<span class="sym">${symbol}</span>`;
	return html`<span class="${name}-pill ${colourPrefix}-${colour}">${symbolMark}${word}</span>`;
}
