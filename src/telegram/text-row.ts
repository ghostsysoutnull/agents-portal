import { letterData, type TappedChoice } from "./button-data.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";
import type { OptionLines } from "./option-lines.ts";
import {
	GREEN,
	type QuestionButtons,
	type TapMeaning,
} from "./question-buttons.ts";
import type { InlineKeyboard } from "./telegram-api.ts";

// One row, a button for each letter of the text's option lines, in the order
// of the text, green for the one preferred. A tap answers at once with the
// letter.
export class TextRow implements QuestionButtons {
	readonly #place: ProjectQuestion;
	readonly #lines: OptionLines;

	constructor(place: ProjectQuestion, lines: OptionLines) {
		this.#place = place;
		this.#lines = lines;
	}

	findKeyboard(): InlineKeyboard {
		const row = this.#lines.letters().map((letter) => ({
			text: letter,
			callback_data: letterData(this.#place, letter),
			...(this.#lines.isPreferred(letter) ? GREEN : {}),
		}));
		return { inline_keyboard: [row] };
	}

	findMeaning(tapped: TappedChoice): TapMeaning | undefined {
		return tapped.mark === "o" && this.#lines.hasLetter(tapped.letter)
			? { kind: "answer", answer: tapped.letter }
			: undefined;
	}
}
