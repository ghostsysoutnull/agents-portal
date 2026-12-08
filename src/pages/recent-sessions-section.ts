import { lengthText } from "../length-text.ts";
import { moneyOf } from "../money-text.ts";
import { type Html, html } from "./html.ts";
import { sessionEndMark } from "./marks.ts";
import { panel } from "./panel.ts";
import type { RecentSession, SessionAnswer } from "./project-answer.ts";
import { sessionLink } from "./session-link.ts";
import type { TimeText } from "./time-text.ts";
import { tokensFigure } from "./tokens-figure.ts";

const NO_DATA = html`<td class="muted" colspan="3">no data</td>`;

// The project's last sessions, newest first: how each ended, its cost and its
// working time.
export class RecentSessionsSection {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(sessions: readonly RecentSession[]): Html {
		if (sessions.length === 0) {
			return panel(
				html`Recent sessions`,
				html`<p class="muted">No sessions yet.</p>`,
			);
		}
		return panel(
			html`Recent sessions`,
			html`<table>
<thead><tr><th>Session</th><th>Agent</th><th>Started</th><th>How it ended</th><th class="number">Tokens</th><th class="number">Money (estimate)</th><th class="number">Working time</th></tr></thead>
<tbody>${sessions.map((session) => this.#row(session))}</tbody>
</table>`,
		);
	}

	#row(recent: RecentSession): Html {
		const { session } = recent;
		return html`<tr><td>${sessionLink(this.#project, session.number, String(session.number))}</td><td>${session.agent}</td><td class="time">${this.#times.clockTime(session.startedAt)}</td><td>${this.#ending(session)}</td>${spend(recent)}</tr>
`;
	}

	// Its mark, then when it handed off or was last seen.
	#ending(session: SessionAnswer): Html {
		const mark = sessionEndMark(session.state);
		if (session.state === "ended") {
			return html`${mark} at ${this.#times.clockTime(session.endedAt)}`;
		}
		if (session.state === "dead") {
			return html`${mark} last seen at ${this.#times.clockTime(session.lastSignOfLife)}`;
		}
		return mark;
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
