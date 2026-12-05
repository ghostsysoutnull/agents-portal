import { type Html, html } from "./html.ts";
import type {
	DoneItem,
	ProjectWorkItem,
	StartedItem,
} from "./project-answer.ts";
import type { SliceSummary } from "./slice-answer.ts";
import { sliceHeadingLink, sliceLink } from "./slice-text.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLabel } from "./work-item-label.ts";

// What a list section is called, and the line it shows when it is empty.
type ListHeading = { readonly heading: string; readonly empty: string };

const OPEN: ListHeading = { heading: "Open", empty: "No work item is open." };

// The project's started, open and recently done work items, each linked to its
// Item page, and each slice named linked to its Slice page.
export class WorkItemLists {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	renderStarted(items: readonly StartedItem[]): Html {
		return listSection(
			{ heading: "Started", empty: "No work item is started." },
			items.map(
				(item) =>
					html`${this.#label(item)}, ${heldText(item)}${this.#inSlice(item)}`,
			),
		);
	}

	// In the order of the briefing, and in groups by slice once the project has
	// slices.
	renderOpen(
		items: readonly ProjectWorkItem[],
		slices: readonly SliceSummary[],
	): Html {
		if (items.length === 0 || slices.length === 0) {
			return listSection(
				OPEN,
				items.map((item) => this.#label(item)),
			);
		}
		return html`<h2>${OPEN.heading}</h2>
${this.#sliceGroups(items, slices)}${this.#noSliceGroup(items)}`;
	}

	// Newest first.
	renderRecentlyDone(items: readonly DoneItem[]): Html {
		return listSection(
			{ heading: "Recently done", empty: "No work item is done yet." },
			items.map(
				(item) =>
					html`${this.#label(item)}, done at <span class="time">${this.#times.clockTime(item.doneAt)}</span>${this.#inSlice(item)}`,
			),
		);
	}

	// One group for each slice with open work items, in the slices' order.
	#sliceGroups(
		items: readonly ProjectWorkItem[],
		slices: readonly SliceSummary[],
	): Html[] {
		return slices.flatMap(({ number, title }) => {
			const inSlice = items.filter((item) => item.slice === number);
			if (inSlice.length === 0) {
				return [];
			}
			return [
				html`<h3>${sliceHeadingLink(this.#project, number)}: ${title}</h3>
${this.#labelList(inSlice)}
`,
			];
		});
	}

	// Left out when every open work item is in a slice.
	#noSliceGroup(items: readonly ProjectWorkItem[]): Html | string {
		const inNoSlice = items.filter((item) => item.slice === undefined);
		if (inNoSlice.length === 0) {
			return "";
		}
		return html`<h3>In no slice: ${workItemCount(inNoSlice.length)}</h3>
${this.#labelList(inNoSlice)}`;
	}

	#labelList(items: readonly ProjectWorkItem[]): Html {
		return itemList(items.map((item) => this.#label(item)));
	}

	#label(item: ProjectWorkItem): Html {
		return workItemLabel(this.#project, item);
	}

	// Such as ", in slice 3", and nothing for a work item in no slice.
	#inSlice({ slice }: ProjectWorkItem): Html | string {
		return slice === undefined
			? ""
			: html`, in ${sliceLink(this.#project, slice)}`;
	}
}

function heldText({ heldBy }: StartedItem): string {
	return heldBy === undefined ? "not held" : `held by session ${heldBy}`;
}

// Such as "4 work items", or "1 work item".
function workItemCount(count: number): string {
	return count === 1 ? "1 work item" : `${count} work items`;
}

// A section with nothing in it says so in one line.
function listSection(
	{ heading, empty }: ListHeading,
	lines: readonly Html[],
): Html {
	if (lines.length === 0) {
		return html`<h2>${heading}</h2>
<p class="muted">${empty}</p>`;
	}
	return html`<h2>${heading}</h2>
${itemList(lines)}`;
}

function itemList(lines: readonly Html[]): Html {
	return html`<ul>${lines.map(
		(line) => html`<li>${line}</li>
`,
	)}</ul>`;
}
