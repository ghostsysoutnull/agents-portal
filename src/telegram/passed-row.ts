import { passedOptionData } from "./button-data.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";
import type { OptionLines } from "./option-lines.ts";
import { GREEN, type QuestionButtons } from "./question-buttons.ts";
import type { InlineKeyboard } from "./telegram-api.ts";

export type PassedRowSetup = {
	readonly place: ProjectQuestion;
	readonly options: readonly string[];
	readonly lines: OptionLines;
};

// One row, a button for each option the agent passed, green for the one
// preferred, for a text whose option lines give no other buttons. A tap
// sends back the option's place, which TapAnswering reads for any question.
export class PassedRow implements QuestionButtons {
	readonly #place: ProjectQuestion;
	readonly #options: readonly string[];
	readonly #lines: OptionLines;

	constructor({ place, options, lines }: PassedRowSetup) {
		this.#place = place;
		this.#options = options;
		this.#lines = lines;
	}

	findKeyboard(): InlineKeyboard | undefined {
		if (this.#options.length === 0) {
			return undefined;
		}
		const row = this.#options.map((option, index) => ({
			text: option,
			callback_data: passedOptionData(this.#place, index),
			...(this.#lines.isPreferred(option) ? GREEN : {}),
		}));
		return { inline_keyboard: [row] };
	}

	findMeaning(): undefined {
		return undefined;
	}
}
