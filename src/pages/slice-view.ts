import { asOfLine, descriptionLine, projectLinkLine } from "./head-lines.ts";
import { type Html, html } from "./html.ts";
import type { WholeWorkItem } from "./item-answer.ts";
import { kindMark, sliceStateMark, statusMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import type { SliceAnswer } from "./slice-answer.ts";
import { SliceHistorySection } from "./slice-history-section.ts";
import { progressText } from "./slice-text.ts";
import { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

// The Slice page: one slice and its work items, as of when it was loaded,
// made from what its slice address answers.
export class SliceView {
	readonly #project: string;
	readonly #answer: SliceAnswer;
	readonly #times: TimeText;

	constructor(project: string, answer: SliceAnswer, timeZone: string) {
		this.#project = project;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const { number, title } = this.#answer.slice;
		return framedPage({
			title: `Slice ${number} ${title}`,
			main: this.#main(),
		});
	}

	#main(): Html {
		const { slice, items } = this.#answer;
		const history = new SliceHistorySection(
			this.#times,
			this.#project,
			slice.number,
		);
		return html`${this.#head()}
${this.#workItems(items)}
${history.render(slice.history)}`;
	}

	// The link to its project, the number and the title, when it was loaded,
	// the state and how far it is, then the description.
	#head(): Html {
		const { asOf, slice } = this.#answer;
		return html`${projectLinkLine(this.#project)}
<h1>Slice ${slice.number} ${slice.title}</h1>
${asOfLine(this.#times, asOf)}
<p>${sliceStateMark(slice.state)} ${progressText(slice.counts)}</p>
${descriptionLine(slice.description)}`;
	}

	// In the order of their numbers.
	#workItems(items: readonly WholeWorkItem[]): Html {
		if (items.length === 0) {
			return html`<h2>Work items</h2>
<p class="muted">No work items.</p>`;
		}
		return html`<h2>Work items</h2>
<table>
<thead><tr><th>Work item</th><th>Kind</th><th>Title</th><th>Status</th></tr></thead>
<tbody>${items.map((item) => this.#workItemRow(item))}</tbody>
</table>`;
	}

	#workItemRow({ id, kind, title, status }: WholeWorkItem): Html {
		return html`<tr><td>${workItemLink(this.#project, id)}</td><td>${kindMark(kind)}</td><td>${title}</td><td>${statusMark(status)}</td></tr>
`;
	}
}
