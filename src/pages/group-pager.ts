import type { GroupSummary } from "./group-answer.ts";
import type { GroupKind } from "./group-kind.ts";
import { listProgress } from "./group-progress.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark } from "./marks.ts";

// The control in the head of the Slice page or the Epic page: a step to the one
// before, the number of this one that opens the list of every one of the
// project, and a step to the one after. The list opens without a script.
export class GroupPager {
	readonly #kind: GroupKind;
	readonly #project: string;
	readonly #groups: readonly GroupSummary[];
	readonly #current: number;

	// The groups are all of the project's slices or all of its epics, in the
	// order the project's answer gives them.
	constructor(
		kind: GroupKind,
		project: string,
		{ groups, current }: { groups: readonly GroupSummary[]; current: number },
	) {
		this.#kind = kind;
		this.#project = project;
		this.#groups = groups;
		this.#current = current;
	}

	render(): Html {
		const at = this.#groups.findIndex(({ number }) => number === this.#current);
		return html`<nav class="pager">${this.#step("prev", "‹", this.#groups[at - 1])}<details class="picker"><summary>${this.#kind.heading} ${this.#current} <span class="caret">▾</span></summary><div class="pick-list">${this.#groups.map((group) => this.#line(group))}</div></details>${this.#step("next", "›", this.#groups[at + 1])}</nav>`;
	}

	// An arrow that leads to the group, or is greyed and leads nowhere.
	#step(side: "prev" | "next", arrow: string, group?: GroupSummary): Html {
		if (group === undefined) {
			return html`<span class="step ${side} off">${arrow}</span>`;
		}
		const pointerText = `${this.#kind.heading} ${group.number}: ${group.title}`;
		return html`<a class="step ${side}" href="${this.#pathOf(group)}" title="${pointerText}">${arrow}</a>`;
	}

	#line(group: GroupSummary): Html {
		const { number, title, state, counts } = group;
		const isCurrent = number === this.#current;
		const lineClass = isCurrent ? "pick current" : "pick";
		return html`<a class="${lineClass}" href="${this.#pathOf(group)}"><span class="pick-num">${this.#kind.heading} ${number}</span><span class="pick-title">${title}</span>${groupStateMark(state)}${listProgress(counts)}</a>`;
	}

	#pathOf({ number }: GroupSummary): string {
		return this.#kind.pathOf(this.#project, number);
	}
}
