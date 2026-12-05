export class InvalidCauseError extends Error {
	constructor(item: string, cause: string) {
		super(
			`Work item ${cause} cannot be the cause of ${item}: name another work item of the same project, or "unknown".`,
		);
	}
}
