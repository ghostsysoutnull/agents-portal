import { QuestionDoesNotFitError } from "../record/question-does-not-fit-error.ts";
import type { Questions, TelegramAnswer } from "../record/questions.ts";
import { lastLineOfRecorded } from "./question-last-line.ts";
import type { QuestionOfProject } from "./question-lookup.ts";

// An answer given on Telegram, to a question found in the record.
export type GivenOnTelegram = QuestionOfProject & { readonly answer: string };

// Records the answers given on Telegram through the record's questions.
export class TelegramAnswers {
	readonly #questions: Pick<Questions, "answerOnTelegram">;

	constructor(questions: Pick<Questions, "answerOnTelegram">) {
		this.#questions = questions;
	}

	// Answers with what the bot says of it, and undefined when the answer is
	// recorded: the question's message then changes at the next pass. The
	// question's state is read first, so that a long answer to a question no
	// longer open gets its last line.
	give({ project, question, answer }: GivenOnTelegram): string | undefined {
		if (question.state !== "open") {
			return lastLineOfRecorded(project, question);
		}
		return this.#record({ project, question: question.number, answer });
	}

	// A question answered a moment before records nothing, and gets its last
	// line. An answer too long gets the record's refusal.
	#record(given: TelegramAnswer): string | undefined {
		try {
			const { recorded, question } = this.#questions.answerOnTelegram(given);
			return recorded ? undefined : lastLineOfRecorded(given.project, question);
		} catch (error) {
			if (error instanceof QuestionDoesNotFitError) {
				return error.message;
			}
			throw error;
		}
	}
}
