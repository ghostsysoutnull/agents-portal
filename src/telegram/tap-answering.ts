import type { ProjectQuestion } from "./call-failure-lines.ts";
import type { QuestionLookup } from "./question-lookup.ts";
import type { GivenOnTelegram, TelegramAnswers } from "./telegram-answers.ts";
import type { Tap, TapAnswer } from "./telegram-api.ts";
import { cutAfter } from "./utf16-cut.ts";

// What a question's button carries, as QuestionMessage writes it:
// "q:<key>:<number>:<place>", with the project's key as the API allows it and
// the option's place from 0.
const TAP_DATA = /^q:[A-Z][A-Z0-9]{1,9}:[1-9][0-9]{0,8}:[0-7]$/;

const NO_QUESTION = "This button answers no question.";

// Telegram shows at most so many UTF-16 units of the text that answers a
// tap.
const LONGEST_TAP_TEXT = 200;

// The option a tap chose, by its place among the question's options.
type TappedOption = ProjectQuestion & { readonly place: number };

export type TapAnsweringSetup = {
	readonly lookup: QuestionLookup;
	readonly answers: TelegramAnswers;
};

// Answers the tap on a question's button with the button's option, and says
// what the bot answers the tap.
export class TapAnswering {
	readonly #lookup: QuestionLookup;
	readonly #answers: TelegramAnswers;

	constructor({ lookup, answers }: TapAnsweringSetup) {
		this.#lookup = lookup;
		this.#answers = answers;
	}

	// With no text when the answer is recorded, so that the phone only stops
	// showing the tap as loading.
	answerTo({ id, data }: Tap): TapAnswer {
		const given = this.#findGiven(data);
		const text = given === undefined ? NO_QUESTION : this.#answers.give(given);
		return text === undefined
			? { callback_query_id: id }
			: { callback_query_id: id, text: fittedTapText(text) };
	}

	// Undefined when the data does not name an option of a question the
	// record knows.
	#findGiven(data: string | undefined): GivenOnTelegram | undefined {
		const tapped = findTappedOption(data);
		if (tapped === undefined) {
			return undefined;
		}
		const found = this.#lookup.find(tapped);
		const option = found?.question.options[tapped.place];
		return found === undefined || option === undefined
			? undefined
			: { ...found, answer: option };
	}
}

function findTappedOption(data: string | undefined): TappedOption | undefined {
	if (data === undefined || !TAP_DATA.test(data)) {
		return undefined;
	}
	const [, project = "", question = "", place = ""] = data.split(":");
	return { project, question: Number(question), place: Number(place) };
}

// A longer text is cut to one unit fewer, so that the "…" fits.
function fittedTapText(text: string): string {
	return text.length <= LONGEST_TAP_TEXT
		? text
		: cutAfter(text, LONGEST_TAP_TEXT - 1);
}
