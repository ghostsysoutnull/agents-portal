import { lengthText } from "../length-text.ts";
import { type Html, html } from "./html.ts";
import type { ItemAnswer, WholeWorkItem } from "./item-answer.ts";
import { panel } from "./panel.ts";
import { workItemLabel } from "./work-item-label.ts";

// The sections that tie defects to the work items that caused them.
export class DefectSections {
	readonly #project: string;

	constructor(project: string) {
		this.#project = project;
	}

	// On a defect only: the work item that caused it, and how long it lived
	// when that is known.
	renderCause({ item, cause, time }: ItemAnswer): Html {
		if (item.kind !== "defect") {
			return html``;
		}
		const causedBy =
			cause === undefined ? "unknown" : workItemLabel(this.#project, cause);
		const lived =
			time.livedMs === undefined
				? html``
				: html` It lived ${lengthText(time.livedMs)}.`;
		return panel(html`Cause`, html`<p>Caused by: ${causedBy}.${lived}</p>`);
	}

	renderDefectsCaused(defects: readonly WholeWorkItem[]): Html {
		const heading = html`Defects caused`;
		if (defects.length === 0) {
			return panel(heading, html`<p class="muted">No defects caused.</p>`);
		}
		return panel(
			heading,
			html`<ul>${defects.map((defect) => this.#defect(defect))}</ul>`,
		);
	}

	#defect(defect: WholeWorkItem): Html {
		return html`<li>${workItemLabel(this.#project, defect)}, ${defect.status}</li>
`;
	}
}
