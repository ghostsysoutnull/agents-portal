import type {
	GroupedWorkItem,
	NumberAndTitle,
	WholeGroup,
} from "./group-answer.ts";
import { GroupHistorySection } from "./group-history-section.ts";
import type { GroupKind } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { progressText } from "./group-progress.ts";
import { asOfLine, descriptionLine, projectLinkLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { groupStateMark, kindMark, statusMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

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
	readonly #columnLinks: GroupLinks;

	constructor(project: string, page: GroupPage, timeZone: string) {
		this.#project = project;
		this.#page = page;
		this.#times = new TimeText(timeZone, page.asOf);
		this.#columnLinks = new GroupLinks(page.column.kind, project);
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
<table>
<thead><tr><th>Work item</th><th>Kind</th><th>Title</th><th>Status</th><th>${this.#page.column.kind.heading}</th></tr></thead>
<tbody>${items.map((item) => this.#workItemRow(item))}</tbody>
</table>`;
	}

	#workItemRow(item: GroupedWorkItem): Html {
		const { id, kind, title, status } = item;
		return html`<tr><td>${workItemLink(this.#project, id)}</td><td>${kindMark(kind)}</td><td>${title}</td><td>${statusMark(status)}</td><td>${this.#columnCell(item)}</td></tr>
`;
	}

	// The epic or the slice the work item is in.
	#columnCell(item: GroupedWorkItem): Html | string {
		const { kind, groups } = this.#page.column;
		return this.#columnLinks.cellOf(item[kind.field], groups);
	}
}
