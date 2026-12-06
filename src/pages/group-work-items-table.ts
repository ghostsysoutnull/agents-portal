import type { GroupedWorkItem, NumberAndTitle } from "./group-answer.ts";
import type { GroupKind } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import { kindMark, statusMark } from "./marks.ts";
import { workItemLink } from "./work-item-link.ts";

// The work items of a slice or an epic, in a table whose last column names the
// epic or the slice each is in.
export class GroupWorkItemsTable {
	readonly #project: string;
	readonly #column: GroupKind;
	readonly #columnGroups: readonly NumberAndTitle[];
	readonly #columnLinks: GroupLinks;

	// The column is the kind of what the work items are in, with those, for
	// their titles.
	constructor(
		project: string,
		column: {
			readonly kind: GroupKind;
			readonly groups: readonly NumberAndTitle[];
		},
	) {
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
		return html`<tr><td>${workItemLink(this.#project, id)}</td><td>${kindMark(kind)}</td><td>${title}</td><td>${statusMark(status)}</td><td>${this.#columnCell(item)}</td></tr>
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
