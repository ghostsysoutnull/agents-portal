import type { WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { DoneItem, StartedItem } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLabel } from "./work-item-label.ts";

// What a list section is called, and the line it shows when it is empty.
type ListHeading = { readonly heading: string; readonly empty: string };

// The project's started, open and recently done work items, each linked to its
// Item page.
export class WorkItemLists {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	renderStarted(items: readonly StartedItem[]): Html {
		return listSection(
			{ heading: "Started", empty: "No work item is started." },
			items.map((item) => html`${this.#label(item)}, ${heldText(item)}`),
		);
	}

	// In the order of the briefing.
	renderOpen(items: readonly WorkItemAnswer[]): Html {
		return listSection(
			{ heading: "Open", empty: "No work item is open." },
			items.map((item) => this.#label(item)),
		);
	}

	// Newest first.
	renderRecentlyDone(items: readonly DoneItem[]): Html {
		return listSection(
			{ heading: "Recently done", empty: "No work item is done yet." },
			items.map(
				(item) =>
					html`${this.#label(item)}, done at <span class="time">${this.#times.clockTime(item.doneAt)}</span>`,
			),
		);
	}

	#label(item: WorkItemAnswer): Html {
		return workItemLabel(this.#project, item);
	}
}

function heldText({ heldBy }: StartedItem): string {
	return heldBy === undefined ? "not held" : `held by session ${heldBy}`;
}

// A section with nothing in it says so in one line.
function listSection(
	{ heading, empty }: ListHeading,
	lines: readonly Html[],
): Html {
	if (lines.length === 0) {
		return html`<h2>${heading}</h2>
<p class="muted">${empty}</p>`;
	}
	return html`<h2>${heading}</h2>
<ul>${lines.map(
		(line) => html`<li>${line}</li>
`,
	)}</ul>`;
}
