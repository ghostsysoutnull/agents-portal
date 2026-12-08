import type { AnswerPlace, ClosedBecause } from "../record/questions.ts";

// What a question was asked with, as GET /projects/{project}/questions
// answers it. The work item is absent when its session held none.
export type AskedQuestion = {
	readonly number: number;
	readonly session: number;
	readonly sessionName?: string;
	readonly item?: string;
	readonly text: string;
	readonly options: readonly string[];
};

// A question that is no longer open: answered, or closed and why.
export type SettledQuestion = AskedQuestion &
	(
		| {
				readonly state: "answered";
				readonly answer: string;
				readonly where: AnswerPlace;
		  }
		| { readonly state: "closed"; readonly closedBecause: ClosedBecause }
	);

// A question as the sender reads it, with only the fields it uses.
export type QuestionAnswer =
	| (AskedQuestion & { readonly state: "open" })
	| SettledQuestion;

// What GET /projects/{project}/questions answers: in the order of their
// numbers.
export type QuestionsAnswer = {
	readonly questions: readonly QuestionAnswer[];
};
