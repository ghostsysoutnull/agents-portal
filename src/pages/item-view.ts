import type { ProjectIdentity } from "./activity-head.ts";
import { CommitsSection } from "./commits-section.ts";
import { costSection } from "./cost-section.ts";
import { DefectSections } from "./defect-sections.ts";
import { FindingsSection } from "./findings-section.ts";
import { EPIC, type GroupKind, SLICE } from "./group-kind.ts";
import { GroupLinks } from "./group-links.ts";
import { HistorySection } from "./history-section.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer, ItemGroup } from "./item-answer.ts";
import { itemFigures } from "./item-figures.ts";
import { itemNotesOf } from "./item-notes.ts";
import { ItemTexts } from "./item-texts.ts";
import { ItemTimeSection } from "./item-time-section.ts";
import { controlledHead } from "./location-head.ts";
import { statusMark } from "./marks.ts";
import { NotesSection } from "./notes-section.ts";
import { framedPage } from "./page-frame.ts";
import { pathLinksTo } from "./path-links.ts";
import { retrospectivePath } from "./project-paths.ts";
import { ITEM_LABELS } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";
import { kindPill, statusPill } from "./work-item-pills.ts";

// The Item page: everything about one work item, as of when it was loaded,
// made from what its work item address answers.
export class ItemView {
	readonly #identity: ProjectIdentity;
	readonly #answer: ItemAnswer;
	readonly #times: TimeText;

	constructor(identity: ProjectIdentity, answer: ItemAnswer, timeZone: string) {
		this.#identity = identity;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		const { id, title } = this.#answer.item;
		return framedPage({
			title: `${id} ${title}`,
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const answer = this.#answer;
		const times = this.#times;
		const notes = itemNotesOf(answer);
		const links = pathLinksTo(answer.repositoryWeb);
		const look = { labels: ITEM_LABELS, links };
		const defectSections = new DefectSections(this.#identity.key);
		const history = new HistorySection(
			times,
			this.#identity.key,
			answer.item.id,
		);
		return html`${this.#head()}
${this.#subject()}${this.#retrospectiveLine()}
${itemFigures(answer)}
${new ItemTexts(times, this.#identity.key, look).render(answer.item.description, notes.closing)}
<div class="two">
${new NotesSection(times, this.#identity.key, look).render(notes.listed)}${new FindingsSection(times, this.#identity.key, links).render(answer.findings, answer.rework)}
</div>
${new ItemTimeSection(times, this.#identity.key).render(answer)}
${costSection(this.#identity.key, answer)}
${defectSections.renderCause(answer)}
${defectSections.renderDefectsCaused(answer.defectsCaused)}
${new CommitsSection(times, this.#identity.key).render(answer.commits)}
${history.render(answer.history)}`;
	}

	// The project and its key, then the slice and the epic, and when the page
	// was loaded.
	#head(): Html {
		const { asOf, slice, epic } = this.#answer;
		const where = html`<span class="where">${this.#groupText(SLICE, slice)} <span class="sep">/</span> ${this.#groupText(EPIC, epic)}</span>`;
		return controlledHead(this.#times, {
			project: this.#identity,
			asOf,
			control: where,
		});
	}

	// The id and the title, and on the right the kind and the status.
	#subject(): Html {
		const { id, title, kind, status } = this.#answer.item;
		return html`<div class="subject"><h2 class="subject-title"><span class="id">${id}</span> ${title}</h2><div class="subject-state">${kindPill(kind)} ${statusPill(status)}</div></div>`;
	}

	// For a retrospective's work item, a line under the title that links to its
	// page.
	#retrospectiveLine(): Html {
		const { retrospective } = this.#answer;
		if (retrospective === undefined) {
			return html``;
		}
		const address = retrospectivePath(this.#identity.key, retrospective);
		return html`
<p><a href="${address}">Retrospective ${retrospective} of this project.</a></p>`;
	}

	// Such as "slice 3: You see the thing", "slice 3: You see the thing" and
	// the grey mark "archived", or "in no slice".
	#groupText(kind: GroupKind, group: ItemGroup | undefined): Html {
		if (group === undefined) {
			return html`in no ${kind.word}`;
		}
		const link = new GroupLinks(kind, this.#identity.key).link(group.number);
		const archived = group.archived ? html` ${statusMark("archived")}` : html``;
		return html`${link}: ${group.title}${archived}`;
	}
}
