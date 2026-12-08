import { counted, HAS_NON_WHITE_SPACE } from "../record/question-fit.ts";
import type { KeptQuestions } from "./kept-questions.ts";
import type { QuestionLookup } from "./question-lookup.ts";
import type { TelegramAnswers } from "./telegram-answers.ts";
import type { TypedMessage } from "./telegram-api.ts";
import type { ChatOfBot } from "./telegram-chat.ts";

// A text that starts so is for the menu.
const MENU_MARK = "/";

const REPLY_TO_A_QUESTION = "Reply to the message of the question you answer.";

const NO_QUESTION_OPEN = "No question is open.";

const MILLISECONDS_IN_A_SECOND = 1000;

export type TypedAnsweringSetup = {
	readonly lookup: QuestionLookup;
	readonly answers: TelegramAnswers;
	readonly keptQuestions: KeptQuestions;
	// The chat the message came from, and the bot it was written to.
	readonly chatOfBot: ChatOfBot;
};

// Answers a question with a message typed in the connected chat: the
// question whose message it replies to, or the one question open.
export class TypedAnswering {
	readonly #lookup: QuestionLookup;
	readonly #answers: TelegramAnswers;
	readonly #keptQuestions: KeptQuestions;
	readonly #chatOfBot: ChatOfBot;

	constructor(setup: TypedAnsweringSetup) {
		this.#lookup = setup.lookup;
		this.#answers = setup.answers;
		this.#keptQuestions = setup.keptQuestions;
		this.#chatOfBot = setup.chatOfBot;
	}

	// Answers with what the bot says, and undefined when it says nothing: the
	// message is no answer, or the answer is recorded. The text is the answer
	// as typed, with nothing taken off.
	answerTo({ text, date, reply_to_message }: TypedMessage): string | undefined {
		if (text === undefined || !isMeantAsAnswer(text)) {
			return undefined;
		}
		return reply_to_message === undefined
			? this.#answerTheOneOpen(text, date)
			: this.#answerReplied(text, reply_to_message.message_id);
	}

	// A reply to a message that is not a question's was not meant for a
	// question.
	#answerReplied(text: string, repliedTo: number): string | undefined {
		const kept = this.#keptQuestions.findByMessage(this.#chatOfBot, repliedTo);
		const found = kept === undefined ? undefined : this.#lookup.find(kept);
		return found === undefined
			? REPLY_TO_A_QUESTION
			: this.#answers.give({ ...found, answer: text });
	}

	// Only a question asked before the message was written, of a project
	// whose switch has been on since then, is counted: a message read late
	// never answers a question asked after it, and a message typed while the
	// switch was off, when nothing was read, answers nothing once it is
	// turned on. A question whose message did not reach the chat is counted
	// too.
	#answerTheOneOpen(text: string, date: number): string | undefined {
		const open = this.#lookup.findOpenForMessageIn(secondOf(date));
		const [first] = open;
		if (first === undefined) {
			return NO_QUESTION_OPEN;
		}
		if (open.length > 1) {
			return `${counted(open.length)} questions are open. Reply to the message of the one you answer.`;
		}
		return this.#answers.give({ ...first, answer: text });
	}
}

// A text for the menu, a text of white space alone and no text are no
// answer.
function isMeantAsAnswer(text: string): boolean {
	return !text.startsWith(MENU_MARK) && HAS_NON_WHITE_SPACE.test(text);
}

// The start of the second Telegram's date names.
function secondOf(date: number): Temporal.Instant {
	return Temporal.Instant.fromEpochMilliseconds(
		date * MILLISECONDS_IN_A_SECOND,
	);
}
