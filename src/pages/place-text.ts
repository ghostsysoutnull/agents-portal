import type { WorkItemPlace } from "./activity-answer.ts";
import type { NumberAndTitle } from "./group-answer.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { type Html, html } from "./html.ts";

// How a line says where its work item is now: " · slice 10 · epic 3", each
// linked as a row names it, with its title under the pointer.
export class PlaceText {
	readonly #slices: GroupLinks;
	readonly #epics: GroupLinks;

	constructor(project: string) {
		this.#slices = new GroupLinks(SLICE, project);
		this.#epics = new GroupLinks(EPIC, project);
	}

	// With the space that sets it apart from what it follows, and nothing at
	// all for a work item in neither.
	write({ slice, epic }: WorkItemPlace): Html {
		return html`${partOf(this.#slices, slice)}${partOf(this.#epics, epic)}`;
	}
}

function partOf(links: GroupLinks, group: NumberAndTitle | undefined): Html {
	if (group === undefined) {
		return html``;
	}
	return html` <span class="muted">·</span> ${links.linkWithTitle(group)}`;
}
