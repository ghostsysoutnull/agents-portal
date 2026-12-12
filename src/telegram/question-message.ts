import { writeSession } from "../session-text.ts";
import { buttonsOfQuestion } from "./buttons-of-question.ts";
import {
	type FormattedText,
	joined,
	plain,
	styled,
	withStyleOver,
} from "./formatted-text.ts";
import type { AskedQuestion } from "./question-answer.ts";
import type { QuestionButtons } from "./question-buttons.ts";
import { QuestionText } from "./question-text.ts";
import type { MessageBody, MessageChange } from "./telegram-api.ts";
import { cutAfter } from "./utf16-cut.ts";

// The longest title of a work item in the first line, in UTF-16 units.
const LONGEST_TITLE = 100;

// The longest question's text that is sent whole, in UTF-16 units.
const LONGEST_TEXT = 3500;

const REST_AT_TERMINAL = "The rest of the question is at the terminal.";

const PARAGRAPH_BREAK = "\n\n";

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
// with the session's name in bold, the question's text with each option line
// in a grey block of code, a blank line above each run of options, and its
// numbered lines in bold, and the buttons its text gives it. The line that
// says what became of the question is in italic. Sent as entities, so that
// nothing the asker wrote is escaped.
export class QuestionMessage {
	readonly #project: string;
	readonly #question: AskedQuestion;
	readonly #item: NamedItem | undefined;
	readonly #buttons: QuestionButtons;

	constructor({ project, question, item }: QuestionMessageSetup) {
		this.#project = project;
		this.#question = question;
		this.#item = item;
		this.#buttons = buttonsOfQuestion(project, question);
	}

	// A question with no buttons has no reply_markup.
	toSend(): MessageBody {
		const { text, entities } = this.#whole();
		const keyboard = this.#buttons.findKeyboard();
		return keyboard === undefined
			? { text, entities }
			: { text, entities, reply_markup: keyboard };
	}

	// Telegram's docs do not say what a change with no buttons given does to
	// them, so they are given empty, when there were any.
	toChange({ message, lastLine }: QuestionChange): MessageChange {
		const { text, entities } = joined(
			[this.#whole(), styled("italic", lastLine)],
			PARAGRAPH_BREAK,
		);
		return this.#buttons.findKeyboard() === undefined
			? { message_id: message, text, entities }
			: { message_id: message, text, entities, reply_markup: NO_BUTTONS };
	}

	#whole(): FormattedText {
		return joined([this.#firstLine(), this.#body()], PARAGRAPH_BREAK);
	}

	// Such as "AP · session 56 asks, on AP-192 (title)", with the session's name
	// after its number when it has one, the id in monospace.
	#firstLine(): FormattedText {
		const { session, sessionName } = this.#question;
		const asks = `${this.#project} · ${writeSession(session, sessionName)} asks`;
		const line =
			this.#item === undefined
				? plain(asks)
				: joined(
						[
							plain(`${asks}, on `),
							styled("code", this.#item.id),
							plain(` (${cutAfter(this.#item.title, LONGEST_TITLE)})`),
						],
						"",
					);
		return sessionName === undefined
			? line
			: withStyleOver(line, {
					type: "bold",
					offset: line.text.indexOf(`"${sessionName}"`) + 1,
					length: sessionName.length,
				});
	}

	// The limit counts the question's own text, so that the blank lines the
	// styles add do not cut a question that is not too long.
	#body(): FormattedText {
		const { text } = this.#question;
		if (text.length <= LONGEST_TEXT) {
			return new QuestionText(text).styled();
		}
		const cut = new QuestionText(cutAfter(text, LONGEST_TEXT));
		return joined([cut.styled(), styled("italic", REST_AT_TERMINAL)], "\n");
	}
}
