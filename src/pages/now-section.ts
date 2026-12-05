import type { DeadSession, WorkItemAnswer } from "./activity-answer.ts";
import { DeadSessionsTable } from "./dead-sessions-table.ts";
import { type Html, html } from "./html.ts";
import type { ProjectLiveSession } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLabel } from "./work-item-label.ts";

// The live sessions of a project, oldest first, and below them the sessions
// found dead since the last handoff.
export class NowSection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #deadSessionsTable: DeadSessionsTable;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
		this.#deadSessionsTable = new DeadSessionsTable(times, project);
	}

	render(
		sessions: readonly ProjectLiveSession[],
		deadSessions: readonly DeadSession[],
	): Html {
		return html`<h2>Now</h2>
${this.#live(sessions)}
${this.#dead(deadSessions)}`;
	}

	#live(sessions: readonly ProjectLiveSession[]): Html {
		if (sessions.length === 0) {
			return html`<p class="muted">No session is live.</p>`;
		}
		return html`<ul>${sessions.map((session) => this.#liveSession(session))}</ul>`;
	}

	#liveSession({ session, item, heldSince }: ProjectLiveSession): Html {
		const { lastSignOfLife } = session;
		return html`<li>session ${session.number}, ${session.agent}: ${this.#held(item, heldSince)}. Last sign of life at <span class="time">${this.#times.clockTime(lastSignOfLife)}</span>, ${this.#times.ago(lastSignOfLife)}.</li>
`;
	}

	#held(item?: WorkItemAnswer, heldSince?: string): Html {
		if (item === undefined || heldSince === undefined) {
			return html`holds nothing`;
		}
		return html`holds ${workItemLabel(this.#project, item)}, for ${this.#times.elapsedSince(heldSince)}`;
	}

	// Shown only when there are any.
	#dead(sessions: readonly DeadSession[]): Html {
		if (sessions.length === 0) {
			return html``;
		}
		return html`<h3>Found dead since the last handoff</h3>
${this.#deadSessionsTable.render(sessions)}`;
	}
}
