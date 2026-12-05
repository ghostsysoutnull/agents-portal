import { type Html, html } from "./html.ts";
import { lengthText } from "./length-text.ts";
import { moneyOf } from "./money-text.ts";
import type { RecentSession, SessionAnswer } from "./project-answer.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

const NO_DATA = html`<td class="muted" colspan="3">no data</td>`;

// The project's last sessions, newest first: how each ended, its cost and its
// working time.
export class RecentSessionsSection {
	readonly #times: TimeText;

	constructor(times: TimeText) {
		this.#times = times;
	}

	render(sessions: readonly RecentSession[]): Html {
		if (sessions.length === 0) {
			return html`<h2>Recent sessions</h2>
<p class="muted">No sessions yet.</p>`;
		}
		return html`<h2>Recent sessions</h2>
<table>
<thead><tr><th>Session</th><th>Agent</th><th>Started</th><th>How it ended</th><th class="number">Tokens</th><th class="number">Money (estimate)</th><th class="number">Working time</th></tr></thead>
<tbody>${sessions.map((session) => this.#row(session))}</tbody>
</table>`;
	}

	#row(recent: RecentSession): Html {
		const { session } = recent;
		return html`<tr><td>${session.number}</td><td>${session.agent}</td><td class="time">${this.#times.clockTime(session.startedAt)}</td><td>${this.#ending(session)}</td>${spend(recent)}</tr>
`;
	}

	#ending(session: SessionAnswer): string {
		if (session.state === "ended") {
			return `handed off at ${this.#times.clockTime(session.endedAt)}`;
		}
		if (session.state === "dead") {
			return `found dead, last seen at ${this.#times.clockTime(session.lastSignOfLife)}`;
		}
		return "live";
	}
}

// A session none of whose runs reported has no data, which is not the same
// as none spent.
function spend({ usage, time, lastReportAt }: RecentSession): Html {
	if (lastReportAt === undefined) {
		return NO_DATA;
	}
	return html`<td class="number">${tokensFigure(usage)}</td><td class="number">${moneyOf(usage)}</td><td class="number">${lengthText(time.workingMs)}</td>`;
}
