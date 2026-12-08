import { lengthText } from "../length-text.ts";
import type { RunAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { RunRows } from "./run-rows.ts";
import type { SessionRunAnswer } from "./session-answer.ts";
import type { TimeText } from "./time-text.ts";

const WORKING_TIME_HEAD = html`<th class="number">Working time</th>`;

// The runs of one session, all in one table, finished ones with the rest, each
// with its working time. A run with no finish in a session that is found dead
// has stopped: it is not running.
export class SessionRunsTable {
	readonly #times: TimeText;
	readonly #rows: RunRows;

	constructor(times: TimeText) {
		this.#times = times;
		this.#rows = new RunRows(times);
	}

	// A session found dead has the time of its last sign of life, which is when
	// its runs stopped.
	render(runs: readonly SessionRunAnswer[], deadSince?: string): Html {
		return this.#rows.table(
			runs.map((run) => this.#row(run, deadSince)),
			WORKING_TIME_HEAD,
		);
	}

	#row(run: SessionRunAnswer, deadSince?: string): Html {
		const workingTime = html`<td class="number">${lengthText(run.workingMs)}</td>`;
		return this.#rows.row(run, this.#state(run, deadSince), workingTime);
	}

	// Such as "stopped, last seen at 11:59:12".
	#state(run: RunAnswer, deadSince?: string): Html | string {
		if (deadSince !== undefined && run.finishedAt === undefined) {
			return `stopped, last seen at ${this.#times.clockTime(deadSince)}`;
		}
		return this.#rows.state(run);
	}
}
