export class QuestionOfAnotherSessionError extends Error {
	constructor(question: number, askedBy: number) {
		super(
			`Question ${question} was asked by session ${askedBy}: only session ${askedBy} gives its answer.`,
		);
	}
}
