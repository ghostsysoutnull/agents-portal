import type { NumberAndTitle } from "./group-answer.ts";
import type { GroupKind } from "./group-kind.ts";
import { type Html, html } from "./html.ts";

// How the pages name the slices or the epics of a project: each as a link to
// its page.
export class GroupLinks {
	readonly #kind: GroupKind;
	readonly #project: string;

	constructor(kind: GroupKind, project: string) {
		this.#kind = kind;
		this.#project = project;
	}

	// Such as "slice 3", as a sentence names it: with its title under the
	// pointer when the sentence has it.
	link(number: number, title?: string): Html {
		if (title !== undefined) {
			return this.linkWithTitle({ number, title });
		}
		return html`<a href="${this.#pathOf(number)}">${this.#kind.word} ${number}</a>`;
	}

	// Such as "slice 3", as a row names it: with its title under the pointer.
	linkWithTitle({ number, title }: NumberAndTitle): Html {
		return html`<a href="${this.#pathOf(number)}" title="${title}">${this.#kind.word} ${number}</a>`;
	}

	// Such as "Slice 3", to start a heading.
	headingLink(number: number): Html {
		return html`<a href="${this.#pathOf(number)}">${this.#kind.heading} ${number}</a>`;
	}

	// The cell of a row for the one a work item is in, found among those
	// given for its title, or empty for a work item in none.
	cellOf(
		number: number | undefined,
		among: readonly NumberAndTitle[],
	): Html | string {
		if (number === undefined) {
			return "";
		}
		const named = among.find((group) => group.number === number);
		return named === undefined ? this.link(number) : this.linkWithTitle(named);
	}

	#pathOf(number: number): string {
		return this.#kind.pathOf(this.#project, number);
	}
}
