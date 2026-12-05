import { type Html, html } from "./html.ts";
import type { ItemAnswer, WholeWorkItem } from "./item-answer.ts";
import { lengthText } from "./length-text.ts";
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
		return html`<h2>Cause</h2>
<p>Caused by: ${causedBy}.${lived}</p>`;
	}

	renderDefectsCaused(defects: readonly WholeWorkItem[]): Html {
		if (defects.length === 0) {
			return html`<h2>Defects caused</h2>
<p class="muted">No defects caused.</p>`;
		}
		return html`<h2>Defects caused</h2>
<ul>${defects.map((defect) => this.#defect(defect))}</ul>`;
	}

	#defect(defect: WholeWorkItem): Html {
		return html`<li>${workItemLabel(this.#project, defect)}, ${defect.status}</li>
`;
	}
}
