import type { AskedQuestion } from "./question-answer.ts";
import type {
	InlineButton,
	MessageBody,
	MessageChange,
} from "./telegram-api.ts";
import { cutAfter } from "./utf16-cut.ts";

// The longest title of a work item in the first line, in UTF-16 units.
const LONGEST_TITLE = 100;

// The longest question's text that is sent whole, in UTF-16 units.
const LONGEST_TEXT = 3500;

const REST_AT_TERMINAL = "The rest of the question is at the terminal.";

// Taken away by a change.
const NO_BUTTONS = { inline_keyboard: [] };

// The work item the question's session held, with its title now.
export type NamedItem = { readonly id: string; readonly title: string };

export type QuestionMessageSetup = {
	readonly project: string;
	readonly question: AskedQuestion;
	readonly item?: NamedItem;
};

// A changed message, by its id, and the line that says what became of the
// question.
export type QuestionChange = {
	readonly message: number;
	readonly lastLine: string;
};

// The message on Telegram of a question: a first line that says who asks,
// the question's text, and a button for each option. Sent as it is, with no
// parse mode.
export class QuestionMessage {
	readonly #project: string;
	readonly #question: AskedQuestion;
	readonly #item: NamedItem | undefined;

	constructor({ project, question, item }: QuestionMessageSetup) {
		this.#project = project;
		this.#question = question;
		this.#item = item;
	}

	// A question with no options has no buttons.
	toSend(): MessageBody {
		const text = this.#text();
		return this.#question.options.length === 0
			? { text }
			: { text, reply_markup: { inline_keyboard: [this.#buttons()] } };
	}

	// Telegram's docs do not say what a change with no buttons given does to
	// them, so they are given empty, when there were any.
	toChange({ message, lastLine }: QuestionChange): MessageChange {
		const text = `${this.#text()}\n\n${lastLine}`;
		return this.#question.options.length === 0
			? { message_id: message, text }
			: { message_id: message, text, reply_markup: NO_BUTTONS };
	}

	#text(): string {
		return `${this.#firstLine()}\n\n${cutQuestionText(this.#question.text)}`;
	}

	#firstLine(): string {
		const asks = `${this.#project} · session ${this.#question.session} asks`;
		if (this.#item === undefined) {
			return asks;
		}
		const { id, title } = this.#item;
		return `${asks}, on ${id} (${cutAfter(title, LONGEST_TITLE)})`;
	}

	// A tap sends back "q:<key>:<number>:<index>", the option's place from 0.
	#buttons(): InlineButton[] {
		const { number, options } = this.#question;
		return options.map((option, index) => ({
			text: option,
			callback_data: `q:${this.#project}:${number}:${index}`,
		}));
	}
}

function cutQuestionText(text: string): string {
	return text.length <= LONGEST_TEXT
		? text
		: `${cutAfter(text, LONGEST_TEXT)}\n${REST_AT_TERMINAL}`;
}
