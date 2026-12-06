import type { WorkItemKind } from "./activity-answer.ts";
import type { GroupedWorkItem, NumberAndTitle } from "./group-answer.ts";
import type { GroupKind } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import type { WorkItemStatus } from "./item-answer.ts";
import { kindMark, statusMark } from "./marks.ts";
import { workItemLink } from "./work-item-link.ts";

// How a row opens and how its kind and its status are shown.
export type ItemRows = {
	readonly rowTag: (status: WorkItemStatus) => Html;
	readonly kindCell: (kind: WorkItemKind) => Html;
	readonly statusCell: (status: WorkItemStatus) => Html;
};

// The kind and the status as marks, in rows with nothing of their own.
export const MARKED_ROWS: ItemRows = {
	rowTag: () => html`<tr>`,
	kindCell: (kind) => html`<td>${kindMark(kind)}</td>`,
	statusCell: (status) => html`<td>${statusMark(status)}</td>`,
};

// The work items of a slice or an epic, in a table whose last column names the
// epic or the slice each is in.
export class GroupWorkItemsTable {
	readonly #project: string;
	readonly #column: GroupKind;
	readonly #columnGroups: readonly NumberAndTitle[];
	readonly #columnLinks: GroupLinks;
	readonly #rows: ItemRows;

	// The column is the kind of what the work items are in, with those, for
	// their titles.
	constructor(
		project: string,
		column: {
			readonly kind: GroupKind;
			readonly groups: readonly NumberAndTitle[];
		},
		rows: ItemRows,
	) {
		this.#rows = rows;
		this.#project = project;
		this.#column = column.kind;
		this.#columnGroups = column.groups;
		this.#columnLinks = new GroupLinks(column.kind, project);
	}

	render(items: readonly GroupedWorkItem[]): Html {
		return html`<table>
<thead><tr><th>Work item</th><th>Kind</th><th>Title</th><th>Status</th><th>${this.#column.heading}</th></tr></thead>
<tbody>${items.map((item) => this.#row(item))}</tbody>
</table>`;
	}

	#row(item: GroupedWorkItem): Html {
		const { id, kind, title, status } = item;
		return html`${this.#rows.rowTag(status)}<td>${workItemLink(this.#project, id)}</td>${this.#rows.kindCell(kind)}<td>${title}</td>${this.#rows.statusCell(status)}<td>${this.#columnCell(item)}</td></tr>
`;
	}

	// The epic or the slice the work item is in.
	#columnCell(item: GroupedWorkItem): Html | string {
		return this.#columnLinks.cellOf(
			item[this.#column.field],
			this.#columnGroups,
		);
	}
}
