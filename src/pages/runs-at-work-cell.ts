import type { RunAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { whoMark } from "./marks.ts";
import { runName } from "./run-name.ts";
import type { TimeText } from "./time-text.ts";

// Of a run, what the cell reads.
type RunAtWork = Pick<
	RunAnswer,
	| "subAgentId"
	| "subAgentType"
	| "startedAt"
	| "startedAgainAt"
	| "lastReportAt"
	| "finishedAt"
>;

// A live session with its runs, as a project's activity or its timeline
// gives it: of the session, the cell reads its number alone.
export type SessionWithRuns = {
	readonly session: { readonly number: number };
	readonly runs: readonly RunAtWork[];
};

// The cell "At work on it now" of a work item under way: the runs of the
// session that holds it that have not finished, one line each, in the order
// of the session's runs.
export class RunsAtWorkCell {
	readonly #times: TimeText;
	readonly #sessions: readonly SessionWithRuns[];

	constructor(times: TimeText, sessions: readonly SessionWithRuns[]) {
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

	#runsOf(heldBy: number | undefined): readonly RunAtWork[] {
		const live = this.#sessions.find(
			({ session }) => session.number === heldBy,
		);
		return live?.runs ?? [];
	}

	// The main agent runs for the whole session, not for the work item, so it
	// has no "running for".
	#line(run: RunAtWork): Html {
		if (run.subAgentId === undefined) {
			return html`<div>${whoMark(runName(run))} ${this.#lastReport(run)}</div>`;
		}
		return html`<div>${whoMark(runName(run))} running for ${this.#times.elapsedSince(run.startedAgainAt ?? run.startedAt)}, ${this.#lastReport(run)}</div>`;
	}

	// Such as "last report 7 s ago", or "no data" for a run with no report.
	#lastReport({ lastReportAt }: RunAtWork): string {
		return lastReportAt === undefined
			? "no data"
			: `last report ${this.#times.ago(lastReportAt)}`;
	}
}
