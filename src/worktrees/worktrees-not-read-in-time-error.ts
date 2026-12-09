export class WorktreesNotReadInTimeError extends Error {
	constructor(limit: Temporal.Duration) {
		super(
			`The worktrees there could not be read within ${limit.total("seconds")} seconds.`,
		);
	}
}
