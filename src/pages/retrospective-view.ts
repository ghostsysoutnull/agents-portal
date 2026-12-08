import type { ProjectIdentity } from "./activity-head.ts";
import { HistorySection } from "./history-section.ts";
import { type Html, html } from "./html.ts";
import { controlledHead } from "./location-head.ts";
import { statusMark } from "./marks.ts";
import { framedPage } from "./page-frame.ts";
import { panel } from "./panel.ts";
import { pathLinksTo } from "./path-links.ts";
import type { RetrospectiveDetailAnswer } from "./retrospective-detail-answer.ts";
import { RetrospectiveKindsSection } from "./retrospective-kinds-section.ts";
import { RetrospectiveReadSection } from "./retrospective-read-section.ts";
import {
	judgedSection,
	suggestionsSection,
} from "./retrospective-suggestions-section.ts";
import type { RetrospectiveAnswer } from "./retrospectives-answer.ts";
import { heldLine, starterOf } from "./retrospectives-section.ts";
import { sessionLink } from "./session-link.ts";
import { ITEM_LABELS, textInParts } from "./text-in-parts.ts";
import { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

const UNDER_WAY_NOTE = "Under way: no closing note yet.";
const NO_NOTE = "No closing note.";

// The Retrospective page: one retrospective, as of when it was loaded, made
// from what its address answers and the project's retrospectives. It is under
// way when it is the newest and its work item is started: an older one brought
// back is not.
export class RetrospectiveView {
	readonly #identity: ProjectIdentity;
	readonly #answer: RetrospectiveDetailAnswer;
	readonly #times: TimeText;

	constructor(
		identity: ProjectIdentity,
		answer: RetrospectiveDetailAnswer,
		timeZone: string,
	) {
		this.#identity = identity;
		this.#answer = answer;
		this.#times = new TimeText(timeZone, answer.asOf);
	}

	render(): Html {
		return framedPage({
			title: `Retrospective ${this.#answer.retrospective.number}`,
			main: this.#main(),
			mainClass: "wide",
		});
	}

	#main(): Html {
		const { read, kinds, suggestions, judged, history, retrospective } =
			this.#answer;
		const project = this.#identity.key;
		const links = pathLinksTo(undefined);
		return html`${this.#head()}
${this.#subject()}
${this.#facts()}
${new RetrospectiveReadSection(project).render({ read })}
${new RetrospectiveKindsSection(project, this.#times, links).render(kinds)}
${suggestionsSection(suggestions, project, retrospective.number)}
${judgedSection(judged, project)}
${this.#closingNote(retrospective)}
${new HistorySection(this.#times, project, retrospective.item).render(history)}`;
	}

	#head(): Html {
		const { number } = this.#answer.retrospective;
		return controlledHead(this.#times, {
			project: this.#identity,
			asOf: this.#answer.asOf,
			control: html`<span class="where">Retrospective ${number}</span>`,
		});
	}

	#subject(): Html {
		const { retrospective } = this.#answer;
		const { number, status } = retrospective;
		return html`<div class="subject"><h2 class="subject-title">Retrospective ${number}</h2><div class="subject-state">${statusMark(status)}${heldLine(this.#identity.key, retrospective)}</div></div>`;
	}

	// Its work item, the session that started it and when.
	#facts(): Html {
		const { retrospective } = this.#answer;
		const { item, startedAt } = retrospective;
		const starter = sessionLink(this.#identity.key, starterOf(retrospective));
		return html`<p>Work item ${workItemLink(this.#identity.key, item)}, started by ${starter} at <span class="time">${this.#times.clockTime(startedAt)}</span>.</p>`;
	}

	#closingNote({ summary }: RetrospectiveAnswer): Html {
		if (summary === undefined) {
			const line =
				this.#answer.retrospective.underWay === true ? UNDER_WAY_NOTE : NO_NOTE;
			return panel(html`Closing note`, html`<p class="muted">${line}</p>`);
		}
		const look = { labels: ITEM_LABELS, links: pathLinksTo(undefined) };
		return panel(html`Closing note`, textInParts(summary, look), "closing");
	}
}
