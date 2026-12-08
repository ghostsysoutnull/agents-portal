import type { GroupCounts } from "./group-answer.ts";
import { type Html, html } from "./html.ts";
import { countText } from "./tokens-figure.ts";

const PERCENT = 100;
const NO_WORK_ITEMS = "no work items";
const NO_WORK_ITEMS_YET = "no work items yet";

// How far a slice or an epic is, such as "2 of 5 work items done", or "no work
// items".
export function progressText(counts: GroupCounts): string {
	const total = totalOf(counts);
	if (total === 0) {
		return NO_WORK_ITEMS;
	}
	const workItems = total === 1 ? "work item" : "work items";
	return `${countText(counts.done)} of ${countText(total)} ${workItems} done`;
}

// The share of work items done that ends each step of the bar's green, from the
// first step up to the one before the last. Only all done is the last.
const FIRST_STEP_END = 33;
const SECOND_STEP_END = 66;
const THIRD_STEP_END = 99;
const STEP_LIMITS = [FIRST_STEP_END, SECOND_STEP_END, THIRD_STEP_END];

// How far a slice or an epic is in a table's cell, such as "4 of 5", with a
// bar that holds its share, such as "80%", or "no work items".
export function progressCell(counts: GroupCounts): Html {
	return progressCellOr(counts, NO_WORK_ITEMS);
}

// How far a project is in its row of the Projects page, as a slice is in its
// cell, or "no work items yet".
export function projectProgressCell(counts: GroupCounts): Html {
	return progressCellOr(counts, NO_WORK_ITEMS_YET);
}

function progressCellOr(counts: GroupCounts, noneText: string): Html {
	const total = totalOf(counts);
	if (total === 0) {
		return html`<span class="muted">${noneText}</span>`;
	}
	return html`${progressBar(counts)}<span class="count-of">${countText(counts.done)} of ${countText(total)}</span>`;
}

// The bar alone, with its share inside, such as "80%". Its counts have work
// items.
export function progressBar(counts: GroupCounts): Html {
	return meter(counts, "");
}

// Whether a slice or an epic has any work item to show a bar for.
export function hasWorkItems(counts: GroupCounts): boolean {
	return totalOf(counts) > 0;
}

// How far it is in a list's line: a smaller bar, or "no work items".
export function listProgress(counts: GroupCounts): Html {
	if (!hasWorkItems(counts)) {
		return html`<span class="muted small">${NO_WORK_ITEMS}</span>`;
	}
	return meter(counts, " mini");
}

function meter(counts: GroupCounts, sizeClass: string): Html {
	const share = shareDone(counts.done, totalOf(counts));
	return html`<span class="${meterClasses(share)}${sizeClass}"><span class="meter-fill" style="width:${share}%"></span><span class="pct">${share}%</span></span>`;
}

// Rounded down, so that only all done reads 100%.
function shareDone(done: number, total: number): number {
	return Math.floor((done * PERCENT) / total);
}

// "l1" to "l4": the step of green the share reaches. Only 100% is "full".
function meterClasses(share: number): string {
	const step = STEP_LIMITS.filter((limit) => share > limit).length + 1;
	return share === PERCENT ? `meter full l${step}` : `meter l${step}`;
}

function totalOf({ open, started, done }: GroupCounts): number {
	return open + started + done;
}
