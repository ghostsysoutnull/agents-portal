export class NoRetrospectiveUnderWayError extends Error {
	constructor(project: string) {
		super(
			`No retrospective is under way in project ${project}: start one first.`,
		);
	}
}
