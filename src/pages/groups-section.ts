import type { GroupSummary } from "./group-answer.ts";
import { EPIC, type GroupKind, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { progressCell } from "./group-progress.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark } from "./marks.ts";
import { panel } from "./panel.ts";

// What the section of a project's slices or of its epics is called, what its
// column of titles is called, and the line it shows when it is empty.
type GroupsTable = {
	readonly kind: GroupKind;
	readonly heading: string;
	readonly titleColumn: string;
	readonly empty: string;
};

export const SLICES: GroupsTable = {
	kind: SLICE,
	heading: "Slices",
	titleColumn: "What you see or do",
	empty: "No slices.",
};

export const EPICS: GroupsTable = {
	kind: EPIC,
	heading: "Epics",
	titleColumn: "What it is for",
	empty: "No epics.",
};

// A project's slices or epics in the order the answer has them, each linked to
// its page, with its title, its state and how far it is.
export class GroupsSection {
	readonly #table: GroupsTable;
	readonly #links: GroupLinks;

	constructor(table: GroupsTable, project: string) {
		this.#table = table;
		this.#links = new GroupLinks(table.kind, project);
	}

	render(groups: readonly GroupSummary[]): Html {
		const { heading, titleColumn, empty, kind } = this.#table;
		if (groups.length === 0) {
			return panel(html`${heading}`, html`<p class="muted">${empty}</p>`);
		}
		return panel(
			html`${heading}`,
			html`<table>
<thead><tr><th>${kind.heading}</th><th>${titleColumn}</th><th>State</th><th>Work items</th></tr></thead>
<tbody>${groups.map((group) => this.#row(group))}</tbody>
</table>`,
		);
	}

	#row(group: GroupSummary): Html {
		return html`<tr><td>${this.#links.linkWithTitle(group)}</td><td>${group.title}</td><td>${groupStateMark(group.state)}</td><td class="progress">${progressCell(group.counts)}</td></tr>
`;
	}
}
