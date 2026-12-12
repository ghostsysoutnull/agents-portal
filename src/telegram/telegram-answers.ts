import { QuestionDoesNotFitError } from "../record/question-does-not-fit-error.ts";
import type { AnswerOfNoSession, Questions } from "../record/questions.ts";
import type { TelegramSwitch } from "../record/telegram-switch.ts";
import { lastLineOfRecorded, turnedOffLine } from "./question-last-line.ts";
import type { QuestionOfProject } from "./question-lookup.ts";

// An answer given on Telegram, to a question found in the record.
export type GivenOnTelegram = QuestionOfProject & { readonly answer: string };

export type AnswersRecord = {
	readonly questions: Pick<Questions, "answerOnTelegram">;
	readonly telegramSwitch: Pick<TelegramSwitch, "isOn">;
};

// Records the answers given on Telegram through the record's questions,
// for the open questions of projects whose switch is on.
export class TelegramAnswers {
	readonly #record: AnswersRecord;

	constructor(record: AnswersRecord) {
		this.#record = record;
	}

	// Answers with what the bot says of it, and undefined when the answer is
	// recorded: the question's message then changes at the next pass.
	give(given: GivenOnTelegram): string | undefined {
		const { project, question, answer } = given;
		return (
			this.findRefusal(given) ??
			this.#recordAnswer({ project, question: question.number, answer })
		);
	}

	// Why nothing given on Telegram is taken for the question, undefined when
	// it is open and its project's switch is on. The question's state is read
	// first, and then the switch as it is now, so that a long answer to a
	// question no longer open gets its last line, and one to a question whose
	// switch is off gets the line for the switch.
	findRefusal({ project, question }: QuestionOfProject): string | undefined {
		if (question.state !== "open") {
			return lastLineOfRecorded(question);
		}
		return this.#record.telegramSwitch.isOn(project)
			? undefined
			: turnedOffLine(project);
	}

	// A question answered a moment before records nothing, and gets its last
	// line. An answer too long gets the record's refusal.
	#recordAnswer(given: AnswerOfNoSession): string | undefined {
		try {
			const { recorded, question } =
				this.#record.questions.answerOnTelegram(given);
			return recorded ? undefined : lastLineOfRecorded(question);
		} catch (error) {
			if (error instanceof QuestionDoesNotFitError) {
				return error.message;
			}
			throw error;
		}
	}
}
