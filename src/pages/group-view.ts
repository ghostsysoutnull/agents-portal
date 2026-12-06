import type {
	GroupedWorkItem,
	NumberAndTitle,
	WholeGroup,
} from "./group-answer.ts";
import { GroupHistorySection } from "./group-history-section.ts";
import type { GroupKind } from "./group-kind.ts";
import { progressText } from "./group-progress.ts";
import { GroupWorkItemsTable } from "./group-work-items-table.ts";
import { asOfLine, descriptionLine, projectLinkLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { TimeText } from "./time-text.ts";

// What the Slice page or the Epic page is made from: the slice or the epic
// with its work items, and the last column of their table, which names the
// epic or the slice each work item is in.
export type GroupPage = {
	readonly kind: GroupKind;
	readonly asOf: string;
	readonly group: WholeGroup;
	// In the order of their numbers.
	readonly items: readonly GroupedWorkItem[];
	readonly column: {
		readonly kind: GroupKind;
		// Those the work items are in, for their titles.
		readonly groups: readonly NumberAndTitle[];
	};
};

// The Slice page or the Epic page: one slice or epic and its work items, as of
// when it was loaded.
export class GroupView {
	readonly #project: string;
	readonly #page: GroupPage;
	readonly #times: TimeText;
	readonly #table: GroupWorkItemsTable;

	constructor(project: string, page: GroupPage, timeZone: string) {
		this.#project = project;
		this.#page = page;
		this.#times = new TimeText(timeZone, page.asOf);
		this.#table = new GroupWorkItemsTable(project, page.column);
	}

	render(): Html {
		return framedPage({ title: this.#name(), main: this.#main() });
	}

	// Such as "Slice 3 You see the thing".
	#name(): string {
		const { kind, group } = this.#page;
		return `${kind.heading} ${group.number} ${group.title}`;
	}

	#main(): Html {
		const { kind, group, items } = this.#page;
		const history = new GroupHistorySection(this.#times, this.#project, {
			kind,
			number: group.number,
		});
		return html`${this.#head()}
${this.#workItems(items)}
${history.render(group.history)}`;
	}

	// The link to its project, the number and the title, when it was loaded,
	// the state and how far it is, then the description.
	#head(): Html {
		const { asOf, group } = this.#page;
		return html`${projectLinkLine(this.#project)}
<h1>${this.#name()}</h1>
${asOfLine(this.#times, asOf)}
<p>${groupStateMark(group.state)} ${progressText(group.counts)}</p>
${descriptionLine(group.description)}`;
	}

	#workItems(items: readonly GroupedWorkItem[]): Html {
		if (items.length === 0) {
			return html`<h2>Work items</h2>
<p class="muted">No work items.</p>`;
		}
		return html`<h2>Work items</h2>
${this.#table.render(items)}`;
	}
}
