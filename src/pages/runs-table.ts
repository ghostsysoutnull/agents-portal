import type { RunAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { RunRows } from "./run-rows.ts";
import type { TimeText } from "./time-text.ts";

// The runs of a live session, one row each, in the order the answer has them:
// those running in a table, and the finished ones folded under their count.
export class RunsTable {
	readonly #rows: RunRows;

	constructor(times: TimeText) {
		this.#rows = new RunRows(times);
	}

	render(session: number, runs: readonly RunAnswer[]): Html {
		const running = runs.filter(isRunning);
		const finished = runs.filter((run) => !isRunning(run));
		return html`${running.length === 0 ? "" : this.#table(running)}
${this.#finishedFold(session, finished)}`;
	}

	// Its id stays the same from one update of the page to the next, so that
	// the update can keep it open. With no finished run there is no fold.
	#finishedFold(session: number, finished: readonly RunAnswer[]): Html {
		if (finished.length === 0) {
			return html``;
		}
		return html`<details id="finished-runs-of-session-${session}">
<summary>${finishedCountText(finished.length)}</summary>
${this.#table(finished)}
</details>`;
	}

	#table(runs: readonly RunAnswer[]): Html {
		return this.#rows.table(
			runs.map((run) => this.#rows.row(run, this.#rows.state(run))),
		);
	}
}

function isRunning(run: RunAnswer): boolean {
	return run.finishedAt === undefined;
}

// Such as "9 finished runs", or "1 finished run".
function finishedCountText(count: number): string {
	return count === 1 ? "1 finished run" : `${count} finished runs`;
}
