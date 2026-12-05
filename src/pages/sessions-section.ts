import type {
	DeadSession,
	LiveSession,
	RunAnswer,
	WorkItemAnswer,
} from "./activity-answer.ts";
import { DeadSessionsTable } from "./dead-sessions-table.ts";
import { type Html, html } from "./html.ts";
import { RunsTable } from "./runs-table.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";
import { workItemLabel } from "./work-item-label.ts";

// The live sessions of a project, each with its runs, and the sessions found
// dead since the last handoff.
export class SessionsSection {
	readonly #times: TimeText;
	readonly #project: string;
	readonly #runsTable: RunsTable;
	readonly #deadSessionsTable: DeadSessionsTable;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
		this.#runsTable = new RunsTable(times);
		this.#deadSessionsTable = new DeadSessionsTable(times, project);
	}

	renderLive(sessions: readonly LiveSession[]): Html {
		if (sessions.length === 0) {
			return html`<h2>Sessions</h2>
<p class="muted">No session is live.</p>`;
		}
		return html`<h2>Sessions</h2>
${sessions.map((session) => this.#liveSession(session))}`;
	}

	// Shown only when there are any.
	renderDead(sessions: readonly DeadSession[]): Html {
		if (sessions.length === 0) {
			return html``;
		}
		return html`<h2>Found dead since the last handoff</h2>
${this.#deadSessionsTable.render(sessions)}`;
	}

	#liveSession({ session, runs, item, heldSince }: LiveSession): Html {
		return html`<h3>Session ${session.number} <span class="muted">${session.agent}</span></h3>
<p>${this.#held(item, heldSince)} Last sign of life ${this.#times.ago(session.lastSignOfLife)}. Tokens so far: ${sessionTokens(runs)}.</p>
${this.#runsTable.render(session.number, runs)}`;
	}

	#held(item?: WorkItemAnswer, heldSince?: string): Html {
		if (item === undefined || heldSince === undefined) {
			return html`Holds no work item.`;
		}
		return html`Holds ${workItemLabel(this.#project, item)}, for ${this.#times.elapsedSince(heldSince)}.`;
	}
}

// Summed over its runs. A session none of whose runs reported has no data.
function sessionTokens(runs: readonly RunAnswer[]): Html | string {
	if (runs.every((run) => run.lastReportAt === undefined)) {
		return "no data";
	}
	return tokensFigure(runs.flatMap((run) => run.usage));
}
