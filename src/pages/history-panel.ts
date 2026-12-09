import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";

// One row of a History panel: the clock time, who, and what happened.
export type HistoryRow = {
	readonly time: string;
	readonly who: Html;
	readonly what: Html | string;
};

// The History panel of a work item's, a slice's, an epic's or a retrospective's
// page. The table takes a class of its own when given one.
export function historyPanel(
	rows: readonly HistoryRow[],
	tableClass?: string,
): Html {
	const open =
		tableClass === undefined
			? html`<table>`
			: html`<table class="${tableClass}">`;
	return panel(
		html`History`,
		html`${open}
<thead><tr><th>Time</th><th>Who</th><th>What happened</th></tr></thead>
<tbody>${rows.map(rowOf)}</tbody>
</table>`,
	);
}

function rowOf({ time, who, what }: HistoryRow): Html {
	return html`<tr><td class="time">${time}</td><td>${who}</td><td>${what}</td></tr>
`;
}
