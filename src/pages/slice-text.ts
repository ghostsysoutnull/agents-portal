import { type Html, html } from "./html.ts";
import { slicePath } from "./project-paths.ts";
import type { SliceCounts, SliceState } from "./slice-answer.ts";

// How the pages name a slice and say how far it is.

// Such as "slice 3", linked to its Slice page.
export function sliceLink(project: string, slice: number): Html {
	return html`<a href="${slicePath(project, slice)}">slice ${slice}</a>`;
}

// Such as "Slice 3", linked to its Slice page, to start a heading.
export function sliceHeadingLink(project: string, slice: number): Html {
	return html`<a href="${slicePath(project, slice)}">Slice ${slice}</a>`;
}

// Such as "under way, 2 of 5 work items done".
export function standingText(slice: {
	readonly state: SliceState;
	readonly counts: SliceCounts;
}): string {
	return `${stateText(slice.state)}, ${progressText(slice.counts)}`;
}

const STATE_WORDS: Readonly<Record<SliceState, string>> = {
	open: "open",
	"under-way": "under way",
	"to-be-checked": "to be checked",
};

function stateText(state: SliceState): string {
	return STATE_WORDS[state];
}

// Such as "2 of 5 work items done", or "no work items".
function progressText({ open, started, done }: SliceCounts): string {
	const total = open + started + done;
	if (total === 0) {
		return "no work items";
	}
	const workItems = total === 1 ? "work item" : "work items";
	return `${done} of ${total} ${workItems} done`;
}
