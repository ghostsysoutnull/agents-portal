import { type Html, html } from "./html.ts";
import { panel } from "./panel.ts";
import type { RecentSession } from "./project-answer.ts";
import { sessionsPath } from "./project-paths.ts";
import type { ListedSession } from "./sessions-answer.ts";
import { SessionsTable } from "./sessions-table.ts";
import type { TimeText } from "./time-text.ts";

// The project's last sessions, newest first: how each ended, its cost and its
// working time, then the link to every session when it has any.
export class RecentSessionsSection {
	readonly #table: SessionsTable;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#table = new SessionsTable(times, project);
		this.#project = project;
	}

	render(sessions: readonly RecentSession[]): Html {
		const table = this.#table.render(sessions.map(listedSession));
		return panel(
			html`Recent sessions`,
			sessions.length === 0
				? table
				: html`${table}
${this.#allSessionsLink()}`,
		);
	}

	#allSessionsLink(): Html {
		return html`<p class="small all-link"><a href="${sessionsPath(this.#project)}">All sessions</a></p>`;
	}
}

// The session with what it spent among its own fields, as the Sessions page
// reads it.
function listedSession({ session, ...spending }: RecentSession): ListedSession {
	return { ...session, ...spending };
}
