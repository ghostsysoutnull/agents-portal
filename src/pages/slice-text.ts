import { type Html, html } from "./html.ts";
import { slicePath } from "./project-paths.ts";
import type { SliceCounts, SliceSummary } from "./slice-answer.ts";

// How the pages name a slice and say how far it is.

// Such as "slice 3", linked to its Slice page.
export function sliceLink(project: string, slice: number): Html {
	return html`<a href="${slicePath(project, slice)}">slice ${slice}</a>`;
}

// Such as "slice 3", linked to its Slice page, with its title under the
// pointer.
export function titledSliceLink(
	project: string,
	{ number, title }: SliceSummary,
): Html {
	return html`<a href="${slicePath(project, number)}" title="${title}">slice ${number}</a>`;
}

// Such as "Slice 3", linked to its Slice page, to start a heading.
export function sliceHeadingLink(project: string, slice: number): Html {
	return html`<a href="${slicePath(project, slice)}">Slice ${slice}</a>`;
}

// Such as "2 of 5 work items done", or "no work items".
export function progressText(counts: SliceCounts): string {
	const total = totalOf(counts);
	if (total === 0) {
		return "no work items";
	}
	const workItems = total === 1 ? "work item" : "work items";
	return `${counts.done} of ${total} ${workItems} done`;
}

export function totalOf({ open, started, done }: SliceCounts): number {
	return open + started + done;
}
