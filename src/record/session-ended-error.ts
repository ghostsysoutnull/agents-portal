export class SessionEndedError extends Error {
	constructor(project: string, number: number) {
		super(
			`Session ${number} in project ${project} has handed off and ended: take the lead again to start a new session.`,
		);
	}
}
