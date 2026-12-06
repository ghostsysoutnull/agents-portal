import type { ProjectIdentity } from "./activity-head.ts";
import type { WholeGroup } from "./group-answer.ts";
import { GroupHistorySection } from "./group-history-section.ts";
import { EPIC, SLICE } from "./group-kind.ts";
import { progressBar, progressText } from "./group-progress.ts";
import { GroupWorkItemsTable } from "./group-work-items-table.ts";
import { noDescriptionLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import { locationHead } from "./location-head.ts";
import { groupStateMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import type { SliceAnswer } from "./slice-answer.ts";
import { SLICE_LABELS, textInParts } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";

// The Slice page: one slice and its work items, as of when it was loaded, made
// from what its slice address answers.
export class SliceView {
	readonly #project: ProjectIdentity;
	readonly #answer: SliceAnswer;
	readonly #times: TimeText;

	constructor(project: ProjectIdentity, answer: SliceAnswer, timeZone: string) {
		this.#project = project;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const { number, title } = this.#answer.slice;
		return framedPage({
			title: `${SLICE.heading} ${number} ${title}`,
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const { asOf, slice } = this.#answer;
		const history = new GroupHistorySection(this.#times, this.#project.key, {
			kind: SLICE,
			number: slice.number,
			workItemTitles: new Map(
				this.#answer.items.map(({ id, title }) => [id, title]),
			),
		});
		const head = locationHead(this.#times, {
			project: this.#project,
			place: `${SLICE.heading} ${slice.number}`,
			asOf,
		});
		return html`${head}
${this.#subject(slice)}
<div class="two slice-columns">
${panel(html`What it is`, this.#description(slice.description))}
${this.#workItems()}
</div>
${panel(html`History`, history.renderTable(slice.history))}`;
	}

	// The title, and on the right the state and how far the slice is.
	#subject({ title, state, counts }: WholeGroup): Html {
		const hasWorkItems = counts.open + counts.started + counts.done > 0;
		const bar = hasWorkItems ? progressBar(counts) : html``;
		return html`<div class="subject"><h2 class="subject-title">${title}</h2><div class="subject-state">${groupStateMark(state)} ${bar}<span class="count-of">${progressText(counts)}</span></div></div>`;
	}

	#description(text: string): Html {
		return text === "" ? noDescriptionLine() : textInParts(text, SLICE_LABELS);
	}

	#workItems(): Html {
		const { items, slice, epics } = this.#answer;
		if (items.length === 0) {
			return panel(html`Work items`, html`<p class="muted">No work items.</p>`);
		}
		const table = new GroupWorkItemsTable(this.#project.key, {
			kind: EPIC,
			groups: epics,
		});
		return panel(
			html`Work items <span class="count">${slice.counts.done} of ${items.length} done</span>`,
			table.render(items),
		);
	}
}
