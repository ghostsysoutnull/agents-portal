import type { GroupedWorkItem, WholeGroup } from "./group-answer.ts";
import { GroupHistorySection } from "./group-history-section.ts";
import type { GroupKind } from "./group-kind.ts";
import { hasWorkItems, progressBar, progressText } from "./group-progress.ts";
import type { GroupWorkItemsTable } from "./group-work-items-table.ts";
import { noDescriptionLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import type { PathLinks } from "./path-links.ts";
import { textInParts } from "./text-in-parts.ts";
import type { TimeText } from "./time-text.ts";

// What the Slice page and the Epic page have alike: the slice or the epic with
// its work items, as of when it was loaded.
export type GroupPage = {
	readonly project: string;
	readonly times: TimeText;
	readonly kind: GroupKind;
	readonly group: WholeGroup;
	// In the order of their numbers.
	readonly items: readonly GroupedWorkItem[];
	// How the paths in its description are linked.
	readonly links: PathLinks;
};

// What sets the Slice page apart from the Epic page.
export type GroupLook = {
	readonly head: Html;
	readonly descriptionHeading: string;
	readonly labels: readonly string[];
	// The class of the two columns, which keeps the last column of the table
	// from wrapping.
	readonly columnsClass: string;
	readonly table: GroupWorkItemsTable;
};

// The Slice page or the Epic page: one slice or epic and its work items, as of
// when it was loaded.
export class GroupView {
	readonly #page: GroupPage;
	readonly #look: GroupLook;

	constructor(page: GroupPage, look: GroupLook) {
		this.#page = page;
		this.#look = look;
	}

	render(): Html {
		const { kind, group } = this.#page;
		return framedPage({
			title: `${kind.heading} ${group.number} ${group.title}`,
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const { group } = this.#page;
		const { head, descriptionHeading, columnsClass } = this.#look;
		return html`${head}
${this.#subject(group)}
<div class="two ${columnsClass}">
${panel(html`${descriptionHeading}`, this.#description(group.description))}
${this.#workItems()}
</div>
${panel(html`History`, this.#history().renderTable(group.history))}`;
	}

	#history(): GroupHistorySection {
		const { project, times, kind, group, items } = this.#page;
		return new GroupHistorySection(times, project, {
			kind,
			number: group.number,
			workItemTitles: new Map(items.map(({ id, title }) => [id, title])),
		});
	}

	// The title, and on the right the state and how far the group is.
	#subject({ title, state, counts }: WholeGroup): Html {
		const bar = hasWorkItems(counts) ? progressBar(counts) : html``;
		return html`<div class="subject"><h2 class="subject-title">${title}</h2><div class="subject-state">${groupStateMark(state)} ${bar}<span class="count-of">${progressText(counts)}</span></div></div>`;
	}

	#description(text: string): Html {
		return text === ""
			? noDescriptionLine()
			: textInParts(text, {
					labels: this.#look.labels,
					links: this.#page.links,
				});
	}

	#workItems(): Html {
		const { group, items } = this.#page;
		if (items.length === 0) {
			return panel(html`Work items`, html`<p class="muted">No work items.</p>`);
		}
		return panel(
			html`Work items <span class="count">${group.counts.done} of ${items.length} done</span>`,
			this.#look.table.render(items),
		);
	}
}
