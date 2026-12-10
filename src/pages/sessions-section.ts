import { moneyOf } from "../money-text.ts";
import type { DeadSession, LiveSession, RunAnswer } from "./activity-answer.ts";
import { DeadSessionsTable } from "./dead-sessions-table.ts";
import { type Html, html } from "./html.ts";
import { sessionEndMark } from "./marks.ts";
import { panel } from "./panel.ts";
import { PlaceText } from "./place-text.ts";
import { RunsTable } from "./runs-table.ts";
import { SessionHumanAndContext } from "./session-human-and-context.ts";
import { sessionLink } from "./session-link.ts";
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
	readonly #humanAndContext: SessionHumanAndContext;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
		this.#runsTable = new RunsTable(times);
		this.#deadSessionsTable = new DeadSessionsTable(times, project);
		this.#places = new PlaceText(project);
		this.#humanAndContext = new SessionHumanAndContext(times);
	}

	render(
		sessions: readonly LiveSession[],
		deadSessions: readonly DeadSession[],
	): Html {
		return panel(
			html`Sessions`,
			html`${this.#live(sessions)}${this.#dead(deadSessions)}`,
		);
	}

	#live(sessions: readonly LiveSession[]): Html {
		if (sessions.length === 0) {
			return html`<p class="muted">No session is live.</p>`;
		}
		return html`${sessions.map((session) => this.#liveSession(session))}`;
	}

	// Shown only when there are any.
	#dead(sessions: readonly DeadSession[]): Html {
		if (sessions.length === 0) {
			return html``;
		}
		return html`<h3>Found dead since the last handoff</h3>
${this.#deadSessionsTable.render(sessions)}`;
	}

	#liveSession(live: LiveSession): Html {
		const { session, runs } = live;
		return html`<div class="session">
<div class="session-head"><span class="name">${sessionLink(this.#project, session, `Session ${session.number}`)}</span><span class="muted">${session.agent}</span>${sessionEndMark("live")}</div>
<div class="session-holds">${this.#held(live)}</div>
<div class="session-figures">${this.#figures(live)}</div>
${this.#runsTable.render(session.number, runs)}
</div>
`;
	}

	// Such as "Holds AP-38 feature A title · slice 10 · epic 3 for 5 min".
	#held({ item, heldSince, slice, epic }: LiveSession): Html {
		if (item === undefined || heldSince === undefined) {
			return html`<span class="muted">Holds no work item</span>`;
		}
		return html`Holds ${workItemLabel(this.#project, item)}${this.#places.write({ slice, epic })} <span class="muted">for ${this.#times.elapsedSince(heldSince)}</span>`;
	}

	#figures({ session, runs, humanSpokeAt, context }: LiveSession): Html {
		return html`${figure("Last sign of life", this.#times.ago(session.lastSignOfLife))}${this.#humanAndContext.cardYou(humanSpokeAt)}${this.#humanAndContext.cardContext(context)}${tokensAndMoney(runs)}`;
	}
}

function figure(name: string, value: Html | string): Html {
	return html`<span><span class="muted">${name}</span> <b>${value}</b></span>`;
}

// Summed over its runs. A session none of whose runs reported has no data,
// and so no money.
function tokensAndMoney(runs: readonly RunAnswer[]): Html {
	if (runs.every((run) => run.lastReportAt === undefined)) {
		return html`${figure("Tokens", "no data")}${figure("Money (estimate)", "no data")}`;
	}
	const usage = runs.flatMap((run) => run.usage);
	return html`${figure("Tokens", tokensFigure(usage))}${figure("Money (estimate)", moneyOf(usage))}`;
}
