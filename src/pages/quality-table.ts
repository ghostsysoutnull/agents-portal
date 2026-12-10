import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";

// The name of a column is its head: words, or a mark. A head of figures stays
// on one line unless it may wrap.
export type Column = {
	readonly name: Html | string;
	readonly isNumber?: true;
	readonly mayWrap?: true;
};

export type TableWidth = "panel" | "fit";

// What a section is: its heading, the line for no row and its columns.
export type SectionPlan = {
	readonly heading: string;
	readonly emptyLine: string;
	readonly columns: readonly Column[];
};

// A section of the Quality page, a panel: its heading in the bar, and its
// table, or one line when it has no row.
export function tableSection(
	{ heading, emptyLine, columns }: SectionPlan,
	rows: readonly Html[],
	width: TableWidth = "panel",
): Html {
	if (rows.length === 0) {
		return panel(html`${heading}`, html`<p class="muted">${emptyLine}</p>`);
	}
	return panel(html`${heading}`, tableOf(columns, rows, width));
}

// A table in a box of its own: one that does not fit scrolls sideways there,
// and the page stays as wide as the window. A table is as wide as its panel,
// unless it asks to be as wide as it needs.
export function tableOf(
	columns: readonly Column[],
	rows: readonly Html[],
	width: TableWidth = "panel",
): Html {
	const tag = width === "fit" ? html`<table class="fit">` : html`<table>`;
	return html`<div class="table-scroll">${tag}
${headRow(columns)}
<tbody>${rows}</tbody>
</table></div>`;
}

// The label of a part of a section, over its table.
export function subHead(label: string): Html {
	return html`<div class="sub-head">${label}</div>`;
}

// The head of a table: its columns, figures standing right.
export function headRow(columns: readonly Column[]): Html {
	return html`<thead><tr>${columns.map(headOf)}</tr></thead>`;
}

function headOf({ name, isNumber, mayWrap }: Column): Html {
	const numberClass = isNumber === true ? html` class="number"` : html``;
	const wrapStyle =
		mayWrap === true ? html` style="white-space:normal"` : html``;
	return html`<th${numberClass}${wrapStyle}>${name}</th>`;
}

export function row(
	cells: readonly Html[],
	openingTag: Html = html`<tr>`,
): Html {
	return html`${openingTag}${cells}</tr>
`;
}

// A row such as "All" or "Total", which stays at the bottom when the table is
// sorted.
export function bottomRow(cells: readonly Html[]): Html {
	return row(cells, html`<tr data-bottom>`);
}
