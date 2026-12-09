import type { NumberAndTitle } from "./group-answer.ts";
import { SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import type {
	DoneItem,
	ProjectWorkItem,
	StartedItem,
} from "./project-answer.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";
import { kindPillCell } from "./work-item-pills.ts";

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
	readonly #slices: readonly NumberAndTitle[];
	readonly #sliceLinks: GroupLinks;

	constructor(
		times: TimeText,
		project: string,
		slices: readonly NumberAndTitle[],
	) {
		this.#times = times;
		this.#project = project;
		this.#slices = slices;
		this.#sliceLinks = new GroupLinks(SLICE, project);
	}

	renderStarted(items: readonly StartedItem[]): Html {
		return listSection(
			STARTED,
			items.map((item) =>
				this.#row(
					item,
					html`<td>${this.#heldText(item)}</td><td>${this.#sliceOf(item)}</td>`,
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
		const groups = html`${this.#sliceGroups(items)}${this.#noSliceGroup(items)}`;
		return panel(html`${OPEN.heading}`, openTable(groups));
	}

	// Newest first. A done work item may be in an archived slice, which is
	// found among the archived slices for its title.
	renderRecentlyDone(
		items: readonly DoneItem[],
		archivedSlices: readonly NumberAndTitle[],
	): Html {
		const among = [...this.#slices, ...archivedSlices];
		return listSection(
			RECENTLY_DONE,
			items.map((item) =>
				this.#row(
					item,
					html`<td class="time">${this.#times.clockTime(item.doneAt)}</td><td>${this.#sliceLinks.cellOf(item.slice, among)}</td>`,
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
				groupRow(html`${this.#sliceLinks.headingLink(number)}: ${title}`),
				...this.#openRows(inSlice),
			];
		});
	}

	// Left out when every open work item is in a slice.
	#noSliceGroup(items: readonly ProjectWorkItem[]): Html[] {
		const inNoSlice = items.filter((item) => item.slice === undefined);
		if (inNoSlice.length === 0) {
			return [];
		}
		return [
			groupRow(html`In no slice: ${workItemCount(inNoSlice.length)}`),
			...this.#openRows(inNoSlice),
		];
	}

	#openRows(items: readonly ProjectWorkItem[]): Html[] {
		return items.map((item) => this.#row(item, html``));
	}

	// Id, kind and title, then the cells of the section.
	#row({ id, kind, title }: ProjectWorkItem, cells: Html): Html {
		return html`<tr><td>${workItemLink(this.#project, id)}</td>${kindPillCell(kind)}<td>${title}</td>${cells}</tr>
`;
	}

	// Such as "session 4", with its name, linked to its page, or "not held".
	#heldText({ heldBy, heldByName }: StartedItem): Html | string {
		return heldBy === undefined
			? "not held"
			: sessionLink(this.#project, { number: heldBy, name: heldByName });
	}

	// "slice 3", linked with its title under the pointer, or empty for a work
	// item in no slice.
	#sliceOf({ slice }: ProjectWorkItem): Html | string {
		return this.#sliceLinks.cellOf(slice, this.#slices);
	}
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
		return panel(html`${heading}`, html`<p class="muted">${empty}</p>`);
	}
	return panel(html`${heading}`, workItemTable(columns, rows));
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

// One table for all of Open: a group is a row across its three columns, and
// its work items follow it.
function openTable(rows: Html): Html {
	return html`<table class="open">
<thead><tr><th>Id</th><th>Kind</th><th>Title</th></tr></thead>
<tbody>${rows}</tbody>
</table>`;
}

function groupRow(heading: Html): Html {
	return html`<tr class="group"><td colspan="3">${heading}</td></tr>
`;
}
