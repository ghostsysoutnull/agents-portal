import type { DeadSession, WorkItemAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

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

	#row({ session, name, item, lastSignOfLife }: DeadSession): Html {
		const written = { number: session, name };
		return html`<tr><td>${sessionLink(this.#project, written, String(session))}</td><td>${this.#held(item)}</td><td class="time">${this.#times.clockTime(lastSignOfLife)}, ${this.#times.ago(lastSignOfLife)}</td></tr>
`;
	}

	// Its id, linked, its kind as a mark and its title, or "none".
	#held(item?: WorkItemAnswer): Html | string {
		if (item === undefined) {
			return "none";
		}
		return html`${workItemLink(this.#project, item.id)} ${kindMark(item.kind)} ${item.title}`;
	}
}
