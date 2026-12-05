import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import type {
	DoneItem,
	ProjectWorkItem,
	StartedItem,
} from "./project-answer.ts";
import type { SliceSummary } from "./slice-answer.ts";
import { sliceHeadingLink, sliceLink, titledSliceLink } from "./slice-text.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// What a list section is called, the line it shows when it is empty, and the
// columns its table has after the id, the kind and the title.
type ListSection = {
	readonly heading: string;
	readonly empty: string;
	readonly columns: readonly string[];
};

const STARTED: ListSection = {
	heading: "Started",
	empty: "No work item is started.",
	columns: ["Held by", "Slice"],
};

const OPEN: ListSection = {
	heading: "Open",
	empty: "No work item is open.",
	columns: [],
};

const RECENTLY_DONE: ListSection = {
	heading: "Recently done",
	empty: "No work item is done yet.",
	columns: ["Done at", "Slice"],
};

// The project's started, open and recently done work items as tables, each
// linked to its Item page, and each slice named linked to its Slice page.
export class WorkItemLists {
	readonly #times: TimeText;
	readonly #project: string;
	// In their order. A row's slice is found here for its title.
	readonly #slices: readonly SliceSummary[];

	constructor(
		times: TimeText,
		project: string,
		slices: readonly SliceSummary[],
	) {
		this.#times = times;
		this.#project = project;
		this.#slices = slices;
	}

	renderStarted(items: readonly StartedItem[]): Html {
		return listSection(
			STARTED,
			items.map((item) =>
				this.#row(
					item,
					html`<td>${heldText(item)}</td><td>${this.#sliceOf(item)}</td>`,
				),
			),
		);
	}

	// In the order of the briefing, and in groups by slice once the project has
	// slices.
	renderOpen(items: readonly ProjectWorkItem[]): Html {
		if (items.length === 0 || this.#slices.length === 0) {
			return listSection(OPEN, this.#openRows(items));
		}
		return html`<h2>${OPEN.heading}</h2>
${this.#sliceGroups(items)}${this.#noSliceGroup(items)}`;
	}

	// Newest first.
	renderRecentlyDone(items: readonly DoneItem[]): Html {
		return listSection(
			RECENTLY_DONE,
			items.map((item) =>
				this.#row(
					item,
					html`<td class="time">${this.#times.clockTime(item.doneAt)}</td><td>${this.#sliceOf(item)}</td>`,
				),
			),
		);
	}

	// One group for each slice with open work items, in the slices' order.
	#sliceGroups(items: readonly ProjectWorkItem[]): Html[] {
		return this.#slices.flatMap(({ number, title }) => {
			const inSlice = items.filter((item) => item.slice === number);
			if (inSlice.length === 0) {
				return [];
			}
			return [
				html`<h3>${sliceHeadingLink(this.#project, number)}: ${title}</h3>
${workItemTable(OPEN.columns, this.#openRows(inSlice))}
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
${workItemTable(OPEN.columns, this.#openRows(inNoSlice))}`;
	}

	#openRows(items: readonly ProjectWorkItem[]): Html[] {
		return items.map((item) => this.#row(item, html``));
	}

	// Id, kind and title, then the cells of the section.
	#row({ id, kind, title }: ProjectWorkItem, cells: Html): Html {
		return html`<tr><td>${workItemLink(this.#project, id)}</td><td>${kindMark(kind)}</td><td>${title}</td>${cells}</tr>
`;
	}

	// "slice 3", linked with its title under the pointer, or empty for a work
	// item in no slice.
	#sliceOf({ slice }: ProjectWorkItem): Html | string {
		if (slice === undefined) {
			return "";
		}
		const summary = this.#slices.find(({ number }) => number === slice);
		return summary === undefined
			? sliceLink(this.#project, slice)
			: titledSliceLink(this.#project, summary);
	}
}

function heldText({ heldBy }: StartedItem): string {
	return heldBy === undefined ? "not held" : `session ${heldBy}`;
}

// Such as "4 work items", or "1 work item".
function workItemCount(count: number): string {
	return count === 1 ? "1 work item" : `${count} work items`;
}

// A section with nothing in it says so in one line.
function listSection(
	{ heading, empty, columns }: ListSection,
	rows: readonly Html[],
): Html {
	if (rows.length === 0) {
		return html`<h2>${heading}</h2>
<p class="muted">${empty}</p>`;
	}
	return html`<h2>${heading}</h2>
${workItemTable(columns, rows)}`;
}

// Id, kind and title, then the columns of the section.
function workItemTable(
	columns: readonly string[],
	rows: readonly Html[],
): Html {
	return html`<table>
<thead><tr><th>Id</th><th>Kind</th><th>Title</th>${columns.map((column) => html`<th>${column}</th>`)}</tr></thead>
<tbody>${rows}</tbody>
</table>`;
}
