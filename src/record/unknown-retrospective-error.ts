export class UnknownRetrospectiveError extends Error {
	constructor(project: string, retrospective: number | string) {
		super(
			`There is no retrospective ${retrospective} in project ${project}: read the retrospectives for their numbers.`,
		);
	}
}
