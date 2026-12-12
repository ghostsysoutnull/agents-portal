import type { LiveSession } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { questionOpener } from "./question-opener.ts";
import type { TimeText } from "./time-text.ts";
import { UnderWayCells } from "./under-way-cells.ts";
import type { StartedWorkItem } from "./work-answer.ts";

// The work items under way of a project, one row each, in the answer's order.
export class UnderWayTable {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(
		started: readonly StartedWorkItem[],
		sessions: readonly LiveSession[],
	): Html {
		const cells = new UnderWayCells(this.#times, {
			project: this.#project,
			sessions,
			opener: questionOpener,
		});
		return html`<table>
<thead><tr><th>Work item</th><th>Held by</th><th>At work on it now</th><th>Last thing that happened</th></tr></thead>
<tbody>${started.map((workItem) => rowOf(cells, workItem))}</tbody>
</table>`;
	}
}

function rowOf(cells: UnderWayCells, workItem: StartedWorkItem): Html {
	return html`<tr>${cells.write(workItem)}</tr>
`;
}
