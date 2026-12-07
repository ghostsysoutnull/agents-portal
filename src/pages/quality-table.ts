import { type Html, html } from "./html.ts";

// The name of a column is its head: words, or a mark.
export type Column = {
	readonly name: Html | string;
	readonly isNumber?: true;
};

// What a section is: its heading, the line for no row and its columns.
export type SectionPlan = {
	readonly heading: string;
	readonly emptyLine: string;
	readonly columns: readonly Column[];
};

// A section of the Quality page: its heading, and its table, or one line
// when it has no row.
export function tableSection(
	{ heading, emptyLine, columns }: SectionPlan,
	rows: readonly Html[],
): Html {
	if (rows.length === 0) {
		return html`<h2>${heading}</h2>
<p class="muted">${emptyLine}</p>`;
	}
	return html`<h2>${heading}</h2>
${tableOf(columns, rows)}`;
}

// A table in a box of its own: one that does not fit scrolls sideways there,
// and the page stays as wide as the window.
export function tableOf(
	columns: readonly Column[],
	rows: readonly Html[],
): Html {
	return html`<div class="table-scroll"><table>
${headRow(columns)}
<tbody>${rows}</tbody>
</table></div>`;
}

// The head of a table: its columns, figures standing right.
export function headRow(columns: readonly Column[]): Html {
	return html`<thead><tr>${columns.map(headOf)}</tr></thead>`;
}

function headOf({ name, isNumber }: Column): Html {
	return isNumber === true
		? html`<th class="number">${name}</th>`
		: html`<th>${name}</th>`;
}

export function row(
	cells: readonly Html[],
	openingTag: Html = html`<tr>`,
): Html {
	return html`${openingTag}${cells}</tr>
`;
}
