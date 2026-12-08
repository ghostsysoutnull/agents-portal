import type { LiveSession } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { LastHappenedCell } from "./last-happened-cell.ts";
import { questionOpener } from "./question-opener.ts";
import { RunsAtWorkCell } from "./runs-at-work-cell.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import type { StartedWorkItem } from "./work-answer.ts";
import { WorkItemCell } from "./work-item-cell.ts";

// The work items under way, one row each, in the answer's order: the work
// item, who holds it, the runs at work on it now and the last thing that
// happened to it. The session is linked to its page.
export class UnderWayTable {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #workItemCell: WorkItemCell;
	readonly #lastHappenedCell: LastHappenedCell;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
		this.#workItemCell = new WorkItemCell(project);
		this.#lastHappenedCell = new LastHappenedCell(times, project);
	}

	render(
		started: readonly StartedWorkItem[],
		sessions: readonly LiveSession[],
	): Html {
		const runsAtWork = new RunsAtWorkCell(this.#times, sessions);
		return html`<table>
<thead><tr><th>Work item</th><th>Held by</th><th>At work on it now</th><th>Last thing that happened</th></tr></thead>
<tbody>${started.map((workItem) => this.#row(workItem, runsAtWork))}</tbody>
</table>`;
	}

	#row(workItem: StartedWorkItem, runsAtWork: RunsAtWorkCell): Html {
		return html`<tr><td>${this.#workItemCell.write(workItem)}</td>${this.#heldBy(workItem)}${runsAtWork.write(workItem.heldBy)}${this.#lastHappenedCell.write(workItem)}</tr>
`;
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
		return html`<div class="said">${questionOpener(question.number, words)}</div>`;
	}
}
