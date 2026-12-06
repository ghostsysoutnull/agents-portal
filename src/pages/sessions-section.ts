import type { DeadSession, LiveSession, RunAnswer } from "./activity-answer.ts";
import { DeadSessionsTable } from "./dead-sessions-table.ts";
import { type Html, html } from "./html.ts";
import { moneyOf } from "./money-text.ts";
import { PlaceText } from "./place-text.ts";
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
	readonly #places: PlaceText;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
		this.#runsTable = new RunsTable(times);
		this.#deadSessionsTable = new DeadSessionsTable(times, project);
		this.#places = new PlaceText(project);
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

	#liveSession(live: LiveSession): Html {
		const { session, runs } = live;
		return html`<h3>Session ${session.number} <span class="muted">${session.agent}</span></h3>
<p>${this.#held(live)} Last sign of life ${this.#times.ago(session.lastSignOfLife)}. ${tokensAndMoney(runs)}</p>
${this.#runsTable.render(session.number, runs)}`;
	}

	// Such as "Holds AP-38 feature A title · slice 10 · epic 3, for 5 min."
	#held({ item, heldSince, slice, epic }: LiveSession): Html {
		if (item === undefined || heldSince === undefined) {
			return html`Holds no work item.`;
		}
		return html`Holds ${workItemLabel(this.#project, item)}${this.#places.write({ slice, epic })}, for ${this.#times.elapsedSince(heldSince)}.`;
	}
}

// Summed over its runs. A session none of whose runs reported has no data,
// and so no money.
function tokensAndMoney(runs: readonly RunAnswer[]): Html {
	if (runs.every((run) => run.lastReportAt === undefined)) {
		return html`Tokens so far: no data.`;
	}
	const usage = runs.flatMap((run) => run.usage);
	return html`Tokens so far: ${tokensFigure(usage)}. Money so far (estimate): ${moneyOf(usage)}.`;
}
