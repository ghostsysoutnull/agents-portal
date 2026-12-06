import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import type { DoneTodayWorkItem } from "./work-answer.ts";
import { WorkItemCell } from "./work-item-cell.ts";

// The work items finished today, folded under their count, each with the
// clock time it was finished at. The fold's id stays the same from one update
// of the page to the next, so that the update can keep it open.
export class FinishedTodayFold {
	readonly #times: TimeText;
	readonly #workItemCell: WorkItemCell;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#workItemCell = new WorkItemCell(project);
	}

	render(doneToday: readonly DoneTodayWorkItem[]): Html {
		if (doneToday.length === 0) {
			return html`<p class="muted">No work item was finished today.</p>`;
		}
		return html`<details id="finished-today">
<summary>${doneToday.length} finished today</summary>
<table>
<thead><tr><th>Finished at</th><th>Work item</th></tr></thead>
<tbody>${doneToday.map((workItem) => this.#row(workItem))}</tbody>
</table>
</details>`;
	}

	#row(workItem: DoneTodayWorkItem): Html {
		return html`<tr><td class="time">${this.#times.clockTime(workItem.doneAt)}</td><td>${this.#workItemCell.write(workItem)}</td></tr>
`;
	}
}
