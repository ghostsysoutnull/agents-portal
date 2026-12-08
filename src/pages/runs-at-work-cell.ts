import type { LiveSession, RunAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import { runName } from "./run-name.ts";
import type { TimeText } from "./time-text.ts";

// The cell "At work on it now" of a work item under way: the runs of the
// session that holds it that have not finished, one line each, in the order
// of the session's runs.
export class RunsAtWorkCell {
	readonly #times: TimeText;
	readonly #sessions: readonly LiveSession[];

	constructor(times: TimeText, sessions: readonly LiveSession[]) {
		this.#times = times;
		this.#sessions = sessions;
	}

	// "none" for a work item no session holds, and for a session that is not
	// live or has no run that has not finished.
	write(heldBy: number | undefined): Html {
		const running = this.#runsOf(heldBy).filter(
			(run) => run.finishedAt === undefined,
		);
		if (running.length === 0) {
			return html`<td class="who"><span class="muted">none</span></td>`;
		}
		return html`<td class="who">${running.map((run) => this.#line(run))}</td>`;
	}

	#runsOf(heldBy: number | undefined): readonly RunAnswer[] {
		const live = this.#sessions.find(
			({ session }) => session.number === heldBy,
		);
		return live?.runs ?? [];
	}

	// The main agent runs for the whole session, not for the work item, so it
	// has no "running for".
	#line(run: RunAnswer): Html {
		if (run.subAgentId === undefined) {
			return html`<div>${whoMark(runName(run))} ${this.#lastReport(run)}</div>`;
		}
		return html`<div>${whoMark(runName(run))} running for ${this.#times.elapsedSince(run.startedAgainAt ?? run.startedAt)}, ${this.#lastReport(run)}</div>`;
	}

	// Such as "last report 7 s ago", or "no data" for a run with no report.
	#lastReport({ lastReportAt }: RunAnswer): string {
		return lastReportAt === undefined
			? "no data"
			: `last report ${this.#times.ago(lastReportAt)}`;
	}
}
