import { type Html, html } from "./html.ts";
import { LastHappenedCell } from "./last-happened-cell.ts";
import type { QuestionOpener } from "./question-opener.ts";
import { RunsAtWorkCell, type SessionWithRuns } from "./runs-at-work-cell.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import type { StartedWorkItem } from "./work-answer.ts";
import { WorkItemCell } from "./work-item-cell.ts";

// What the cells of one project's work items under way are written with: the
// project their links lead into, its live sessions with their runs, and the
// words that open a question its page's dialog has.
export type UnderWaySetup = {
	readonly project: string;
	readonly sessions: readonly SessionWithRuns[];
	readonly opener: QuestionOpener;
};

// The four cells of a work item under way: the work item, who holds it, the
// runs at work on it now and the last thing that happened to it. The session
// is linked to its page.
export class UnderWayCells {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #opener: QuestionOpener;
	readonly #workItemCell: WorkItemCell;
	readonly #runsAtWorkCell: RunsAtWorkCell;
	readonly #lastHappenedCell: LastHappenedCell;

	constructor(times: TimeText, { project, sessions, opener }: UnderWaySetup) {
		this.#times = times;
		this.#project = project;
		this.#opener = opener;
		this.#workItemCell = new WorkItemCell(project);
		this.#runsAtWorkCell = new RunsAtWorkCell(times, sessions);
		this.#lastHappenedCell = new LastHappenedCell(times, project);
	}

	write(workItem: StartedWorkItem): Html {
		return html`<td>${this.#workItemCell.write(workItem)}</td>${this.#heldBy(workItem)}${this.#runsAtWorkCell.write(workItem.heldBy)}${this.#lastHappenedCell.write(workItem)}`;
	}

	// Such as "session 19" over "for 14 min", and "waits for you for 3 min"
	// under it while the session waits on a question.
	#heldBy(workItem: StartedWorkItem): Html {
		const { heldBy, heldByName, heldSince, question } = workItem;
		if (heldBy === undefined || heldSince === undefined) {
			return html`<td class="who"><span class="muted">not held</span></td>`;
		}
		const holder = { number: heldBy, name: heldByName };
		return html`<td class="who">${sessionLink(this.#project, holder)}<div class="said muted">for ${this.#times.elapsedSince(heldSince)}</div>${this.#waits(question)}</td>`;
	}

	#waits(question: StartedWorkItem["question"]): Html {
		if (question === undefined) {
			return html``;
		}
		const words = `waits for you for ${this.#times.elapsedSince(question.askedAt)}`;
		return html`<div class="said">${this.#opener(question.number, words)}</div>`;
	}
}
