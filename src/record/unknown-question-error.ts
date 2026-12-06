export class UnknownQuestionError extends Error {
	constructor(project: string, number: number | string) {
		super(
			`Project ${project} has no question ${number}: the questions are listed at /api/projects/${project}/questions.`,
		);
	}
}
