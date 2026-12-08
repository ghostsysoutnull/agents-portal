// A cause recorded after the finish; a finish has InvalidCauseError, which
// offers "unknown" too.
export class CauseNotAnotherWorkItemError extends Error {
	constructor(item: string, cause: string) {
		super(
			`Work item ${cause} cannot be the cause of ${item}: name another work item of the same project.`,
		);
	}
}
