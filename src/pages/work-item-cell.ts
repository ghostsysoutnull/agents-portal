import type { NumberAndTitle } from "./group-answer.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import type { PlacedWorkItem } from "./work-answer.ts";
import { workItemLink } from "./work-item-link.ts";

// The cell that names a work item in the tables of the section "Work": its id
// in bold, linked to its Item page, its kind as a mark and its title, then on
// a second line the slice and the epic it is in, each with its title.
export class WorkItemCell {
	readonly #project: string;
	readonly #slices: GroupLinks;
	readonly #epics: GroupLinks;

	constructor(project: string) {
		this.#project = project;
		this.#slices = new GroupLinks(SLICE, project);
		this.#epics = new GroupLinks(EPIC, project);
	}

	write(workItem: PlacedWorkItem): Html {
		const { id, kind, title } = workItem;
		return html`<strong>${workItemLink(this.#project, id)}</strong> ${kindMark(kind)} ${title}${this.#placeLine(workItem)}`;
	}

	// Such as "slice 15, A title · epic 11, A title", and nothing for a work
	// item in neither.
	#placeLine({ slice, epic }: PlacedWorkItem): Html {
		const parts = [
			...partOf(this.#slices, slice),
			...partOf(this.#epics, epic),
		];
		if (parts.length === 0) {
			return html``;
		}
		const joined = parts.map((part, index) =>
			index === 0 ? part : html` · ${part}`,
		);
		return html`<div class="said muted">${joined}</div>`;
	}
}

function partOf(links: GroupLinks, group: NumberAndTitle | undefined): Html[] {
	if (group === undefined) {
		return [];
	}
	return [html`${links.link(group.number)}, ${group.title}`];
}
