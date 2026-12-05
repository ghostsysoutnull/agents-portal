export class UnknownSessionError extends Error {
	constructor(project: string, number: number) {
		super(
			`There is no session ${number} in project ${project}: list the project's sessions.`,
		);
	}
}
