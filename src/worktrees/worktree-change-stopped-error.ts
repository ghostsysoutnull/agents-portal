// A make, a bring-up-to-date or a remove not done at its limit, and stopped
// with every program it started.
export class WorktreeChangeStoppedError extends Error {
	constructor(limit: Temporal.Duration) {
		super(
			`It was not done after ${limit.total("minutes")} minutes, and was stopped.`,
		);
	}
}
