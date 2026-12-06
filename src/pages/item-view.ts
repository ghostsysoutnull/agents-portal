import { CommitsSection } from "./commits-section.ts";
import { costSection } from "./cost-section.ts";
import { DefectSections } from "./defect-sections.ts";
import { FindingsSection } from "./findings-section.ts";
import type { NumberAndTitle } from "./group-answer.ts";
import { EPIC, type GroupKind, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { asOfSentence, projectLink } from "./head-lines.ts";
import { HistorySection } from "./history-section.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer } from "./item-answer.ts";
import { itemFigures } from "./item-figures.ts";
import { itemNotesOf } from "./item-notes.ts";
import { ItemTexts } from "./item-texts.ts";
import { ItemTimeSection } from "./item-time-section.ts";
import { kindMark, statusMark } from "./marks.ts";
import { NotesSection } from "./notes-section.ts";
import { framedPage } from "./page-frame.ts";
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
		const times = this.#times;
		const notes = itemNotesOf(answer);
		const defectSections = new DefectSections(this.#project);
		const history = new HistorySection(times, this.#project, answer.item.id);
		return html`${this.#head()}
${itemFigures(answer)}
${new ItemTexts(times).render(answer.item.description, notes.closing)}
${new NotesSection(times).render(notes.listed)}
${new FindingsSection(times, this.#project).render(answer.findings, answer.rework)}
${new ItemTimeSection(times).render(answer)}
${costSection(answer)}
${defectSections.renderCause(answer)}
${defectSections.renderDefectsCaused(answer.defectsCaused)}
${new CommitsSection(times).render(answer.commits)}
${history.render(answer.history)}`;
	}

	// Its project, its slice and its epic, the id and the title, then the kind
	// and the status and when it was loaded.
	#head(): Html {
		const { asOf, item, slice, epic } = this.#answer;
		return html`<p class="crumbs">${projectLink(this.#project)} <span class="sep">/</span> ${this.#groupText(SLICE, slice)} <span class="sep">/</span> ${this.#groupText(EPIC, epic)}</p>
<h1 class="item-title"><span class="id">${item.id}</span> ${item.title}</h1>
<p class="under-title">${kindMark(item.kind)} ${statusMark(item.status)} <span class="muted">${asOfSentence(this.#times, asOf)}</span></p>`;
	}

	// Such as "slice 3: You see the thing", or "in no slice".
	#groupText(kind: GroupKind, group: NumberAndTitle | undefined): Html {
		if (group === undefined) {
			return html`in no ${kind.word}`;
		}
		const link = new GroupLinks(kind, this.#project).link(group.number);
		return html`${link}: ${group.title}`;
	}
}
