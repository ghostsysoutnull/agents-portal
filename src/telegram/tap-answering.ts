import { findTappedButton, type TappedButton } from "./button-data.ts";
import { buttonsOfQuestion } from "./buttons-of-question.ts";
import type { ChoiceMarking } from "./choice-marking.ts";
import type { KeptQuestions } from "./kept-questions.ts";
import type { TapMeaning } from "./question-buttons.ts";
import type { QuestionLookup, QuestionOfProject } from "./question-lookup.ts";
import type { TelegramAnswers } from "./telegram-answers.ts";
import type { InlineKeyboard, Tap, TapAnswer } from "./telegram-api.ts";
import type { ChatOfBot } from "./telegram-chat.ts";
import { cutAfter } from "./utf16-cut.ts";

const NO_QUESTION = "This button answers no question.";

// Telegram shows at most so many UTF-16 units of the text that answers a
// tap.
const LONGEST_TAP_TEXT = 200;

export type TapAnsweringSetup = {
	readonly lookup: QuestionLookup;
	readonly answers: TelegramAnswers;
	readonly keptQuestions: KeptQuestions;
	// The chat the tap came from, and the bot it was made through.
	readonly chatOfBot: ChatOfBot;
	readonly marking: ChoiceMarking;
};

// A tap's question found in the record, and what the tap means for it.
type FoundTap = {
	readonly found: QuestionOfProject;
	readonly meaning: TapMeaning;
};

// Answers a question with the tap on its button, or changes its buttons to
// show a choice, and says what the bot answers the tap. The question's
// buttons are read from its text, as its message was sent with them.
export class TapAnswering {
	readonly #lookup: QuestionLookup;
	readonly #answers: TelegramAnswers;
	readonly #keptQuestions: KeptQuestions;
	readonly #chatOfBot: ChatOfBot;
	readonly #marking: ChoiceMarking;

	constructor(setup: TapAnsweringSetup) {
		this.#lookup = setup.lookup;
		this.#answers = setup.answers;
		this.#keptQuestions = setup.keptQuestions;
		this.#chatOfBot = setup.chatOfBot;
		this.#marking = setup.marking;
	}

	// With no text when the answer is recorded or the buttons changed, so that
	// the phone only stops showing the tap as loading.
	async answerTo({ id, data }: Tap, updateId: number): Promise<TapAnswer> {
		const tap = this.#findTap(data);
		const text =
			tap === undefined ? NO_QUESTION : await this.#carryOut(tap, updateId);
		return text === undefined
			? { callback_query_id: id }
			: { callback_query_id: id, text: fittedTapText(text) };
	}

	// Undefined when the data names no button of a question the record knows.
	#findTap(data: string | undefined): FoundTap | undefined {
		const tapped = findTappedButton(data);
		const found = tapped === undefined ? undefined : this.#lookup.find(tapped);
		if (tapped === undefined || found === undefined) {
			return undefined;
		}
		const meaning = meaningOf(tapped, found);
		return meaning === undefined ? undefined : { found, meaning };
	}

	// Only an answer records anything. A tap that does not answer is still
	// refused for a question that is not open, or whose switch is off.
	async #carryOut(
		{ found, meaning }: FoundTap,
		updateId: number,
	): Promise<string | undefined> {
		if (meaning.kind === "answer") {
			return this.#answers.give({ ...found, answer: meaning.answer });
		}
		const refusal = this.#answers.findRefusal(found);
		if (refusal !== undefined) {
			return refusal;
		}
		return meaning.kind === "say"
			? meaning.text
			: this.#markChoice(found, { keyboard: meaning.keyboard, updateId });
	}

	// On the message kept for the question in this chat and through this bot,
	// while it was not changed. What Telegram says of the message the tap came
	// from is not read.
	async #markChoice(
		{ project, question }: QuestionOfProject,
		{ keyboard, updateId }: Choosing,
	): Promise<string | undefined> {
		const message = this.#keptQuestions.findUnchangedMessage(
			{ project, question: question.number },
			this.#chatOfBot,
		);
		return message === undefined
			? NO_QUESTION
			: this.#marking.mark(updateId, {
					message_id: message,
					reply_markup: keyboard,
				});
	}
}

// The buttons a tap chose, and the update it came in.
type Choosing = {
	readonly keyboard: InlineKeyboard;
	readonly updateId: number;
};

// A button of an option the agent passed answers with it, whatever buttons
// the question's message has now, so that a button of a message sent before
// the buttons were read from the text still answers.
function meaningOf(
	tapped: TappedButton,
	{ project, question }: QuestionOfProject,
): TapMeaning | undefined {
	if (tapped.mark === "q") {
		const option = question.options[tapped.place];
		return option === undefined
			? undefined
			: { kind: "answer", answer: option };
	}
	return buttonsOfQuestion(project, question).findMeaning(tapped);
}

// A longer text is cut to one unit fewer, so that the "…" fits.
function fittedTapText(text: string): string {
	return text.length <= LONGEST_TAP_TEXT
		? text
		: cutAfter(text, LONGEST_TAP_TEXT - 1);
}
