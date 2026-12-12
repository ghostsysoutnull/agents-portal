export class SampleRunTooLongError extends Error {
	constructor(limit: Temporal.Duration) {
		super(`the scenario took longer than ${limit.total("seconds")} seconds.`);
	}
}
