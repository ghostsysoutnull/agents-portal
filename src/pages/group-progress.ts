import type { GroupCounts } from "./group-answer.ts";
import { type Html, html } from "./html.ts";

const PERCENT = 100;

// How far a slice or an epic is, such as "2 of 5 work items done", or "no work
// items".
export function progressText(counts: GroupCounts): string {
	const total = totalOf(counts);
	if (total === 0) {
		return "no work items";
	}
	const workItems = total === 1 ? "work item" : "work items";
	return `${counts.done} of ${total} ${workItems} done`;
}

// How far a slice or an epic is in a table's cell, such as "4 of 5", with a
// bar filled as far as the work items are done, or "no work items".
export function progressCell(counts: GroupCounts): Html {
	const total = totalOf(counts);
	if (total === 0) {
		return html`<span class="muted">no work items</span>`;
	}
	const donePercent = Math.round((counts.done / total) * PERCENT);
	return html`${counts.done} of ${total}<span class="bar"><span class="bar-filled" style="width:${donePercent}%"></span></span>`;
}

function totalOf({ open, started, done }: GroupCounts): number {
	return open + started + done;
}
