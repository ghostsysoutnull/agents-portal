import type { DeadSession } from "./activity-answer.ts";
import { DeadSessionsTable } from "./dead-sessions-table.ts";
import { type Html, html } from "./html.ts";
import { kindMark } from "./marks.ts";
import { panel } from "./panel.ts";
import type { ProjectLiveSession } from "./project-answer.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import { workItemLink } from "./work-item-link.ts";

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
		return panel(
			html`Now`,
			html`${this.#live(sessions)}
${this.#dead(deadSessions)}`,
		);
	}

	#live(sessions: readonly ProjectLiveSession[]): Html {
		if (sessions.length === 0) {
			return html`<p class="muted">No session is live.</p>`;
		}
		return html`<table class="live">
<thead><tr><th>Session</th><th>Agent</th><th>Holds</th><th class="number">For</th><th>Last sign of life</th></tr></thead>
<tbody>${sessions.map((session) => this.#liveSession(session))}</tbody>
</table>`;
	}

	#liveSession({ session, item, heldSince }: ProjectLiveSession): Html {
		const { lastSignOfLife } = session;
		const holds =
			item === undefined
				? html`<span class="muted">nothing</span>`
				: html`${workItemLink(this.#project, item.id)} ${kindMark(item.kind)} ${item.title}`;
		const heldFor =
			heldSince === undefined ? "" : this.#times.elapsedSince(heldSince);
		return html`<tr><td>${sessionLink(this.#project, session.number, String(session.number))}</td><td>${session.agent}</td><td>${holds}</td><td class="number">${heldFor}</td><td class="time">${this.#times.clockTime(lastSignOfLife)}, ${this.#times.ago(lastSignOfLife)}</td></tr>
`;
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
