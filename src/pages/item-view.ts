import { ClaimsSection } from "./claims-section.ts";
import { costSection } from "./cost-section.ts";
import { DefectSections } from "./defect-sections.ts";
import { FindingsSection } from "./findings-section.ts";
import { asOfLine, descriptionLine, projectLinkLine } from "./head-lines.ts";
import { HistorySection } from "./history-section.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { itemTimeSection } from "./item-time-section.ts";
import { kindMark, statusMark } from "./marks.ts";
import { NotesSection } from "./notes-section.ts";
import { framedPage } from "./page-frame.ts";
import { sliceLink } from "./slice-text.ts";
import { TimeText } from "./time-text.ts";

// The Item page: everything about one work item, as of when it was loaded,
// made from what its work item address answers.
export class ItemView {
	readonly #project: string;
	readonly #answer: ItemAnswer;
	readonly #times: TimeText;

	constructor(project: string, answer: ItemAnswer, timeZone: string) {
		this.#project = project;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const { id, title } = this.#answer.item;
		return framedPage({ title: `${id} ${title}`, main: this.#main() });
	}

	#main(): Html {
		const answer = this.#answer;
		const defectSections = new DefectSections(this.#project);
		const history = new HistorySection(
			this.#times,
			this.#project,
			answer.item.id,
		);
		return html`${this.#head()}
${new NotesSection(this.#times).render(answer.notes)}
${new FindingsSection(this.#times).render(answer.findings, answer.rework)}
${new ClaimsSection(this.#times).render(answer.claims)}
${itemTimeSection(answer)}
${costSection(answer)}
${defectSections.renderCause(answer)}
${defectSections.renderDefectsCaused(answer.defectsCaused)}
${history.render(answer.history)}`;
	}

	// The link to its project, the id and the title, when it was loaded, the
	// kind and the status, its slice, then the description.
	#head(): Html {
		const { asOf, item } = this.#answer;
		return html`${projectLinkLine(this.#project)}
<h1>${item.id} ${item.title}</h1>
${asOfLine(this.#times, asOf)}
<p>${kindMark(item.kind)} ${statusMark(item.status)}</p>
${this.#sliceLine()}
${descriptionLine(item.description)}`;
	}

	// Such as "In slice 3: You see the thing", or "In no slice."
	#sliceLine(): Html {
		const { slice } = this.#answer;
		if (slice === undefined) {
			return html`<p>In no slice.</p>`;
		}
		return html`<p>In ${sliceLink(this.#project, slice.number)}: ${slice.title}</p>`;
	}
}
