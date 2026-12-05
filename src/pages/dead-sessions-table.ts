import type { DeadSession } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLabel } from "./work-item-label.ts";

// The sessions found dead since the last handoff: each with the work item it
// held, if any, and its last sign of life.
export class DeadSessionsTable {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(sessions: readonly DeadSession[]): Html {
		return html`<table>
<thead><tr><th>Session</th><th>Work item it held</th><th>Last sign of life</th></tr></thead>
<tbody>${sessions.map((session) => this.#row(session))}</tbody>
</table>`;
	}

	#row({ session, item, lastSignOfLife }: DeadSession): Html {
		const held =
			item === undefined ? "none" : workItemLabel(this.#project, item);
		return html`<tr><td>${session}</td><td>${held}</td><td class="time">${this.#times.clockTime(lastSignOfLife)}, ${this.#times.ago(lastSignOfLife)}</td></tr>
`;
	}
}
