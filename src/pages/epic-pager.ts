import type { GroupSummary } from "./group-answer.ts";
import { EPIC } from "./group-kind.ts";
import { listProgress } from "./group-progress.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark } from "./marks.ts";

// The control in the head of the Epic page: a step to the epic before, the
// number of this one that opens the list of every epic of the project, and a
// step to the epic after. The list opens without a script.
export class EpicPager {
	readonly #project: string;
	readonly #epics: readonly GroupSummary[];
	readonly #current: number;

	// The epics are all of the project, in the order of their numbers.
	constructor(
		project: string,
		epics: readonly GroupSummary[],
		current: number,
	) {
		this.#project = project;
		this.#epics = epics;
		this.#current = current;
	}

	render(): Html {
		const at = this.#epics.findIndex(({ number }) => number === this.#current);
		return html`<nav class="pager">${this.#step("prev", "‹", this.#epics[at - 1])}<details class="picker"><summary>${EPIC.heading} ${this.#current} <span class="caret">▾</span></summary><div class="pick-list">${this.#epics.map((epic) => this.#line(epic))}</div></details>${this.#step("next", "›", this.#epics[at + 1])}</nav>`;
	}

	// An arrow that leads to the epic, or is greyed and leads nowhere.
	#step(side: "prev" | "next", arrow: string, epic?: GroupSummary): Html {
		if (epic === undefined) {
			return html`<span class="step ${side} off">${arrow}</span>`;
		}
		const pointerText = `${EPIC.heading} ${epic.number}: ${epic.title}`;
		return html`<a class="step ${side}" href="${this.#pathOf(epic)}" title="${pointerText}">${arrow}</a>`;
	}

	#line(epic: GroupSummary): Html {
		const { number, title, state, counts } = epic;
		const isCurrent = number === this.#current;
		const lineClass = isCurrent ? "pick current" : "pick";
		return html`<a class="${lineClass}" href="${this.#pathOf(epic)}"><span class="pick-num">${EPIC.heading} ${number}</span><span class="pick-title">${title}</span>${groupStateMark(state)}${listProgress(counts)}</a>`;
	}

	#pathOf({ number }: GroupSummary): string {
		return EPIC.pathOf(this.#project, number);
	}
}
