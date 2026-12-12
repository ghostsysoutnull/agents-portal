import {
	type ChoicesMark,
	choicesData,
	letterData,
	NO_CHOICE,
	type TappedChoice,
} from "./button-data.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";
import { ALL_PREFERENCES, type NumberedQuestion } from "./option-lines.ts";
import {
	BLUE,
	GREEN,
	type QuestionButtons,
	type TapMeaning,
} from "./question-buttons.ts";
import type { InlineButton, InlineKeyboard } from "./telegram-api.ts";

const CHOSEN_MARK = "✓ ";

const SEND = "Send";

const ANSWER_SEPARATOR = ", ";

export type QuestionRowsSetup = {
	readonly place: ProjectQuestion;
	readonly questions: readonly NumberedQuestion[];
	// Whether the text has an option line Z.
	readonly hasAllPreferences: boolean;
};

// A row for each numbered question of the text, with a button for each of
// its options, and a last row with Z and Send. A tap on an option changes
// the buttons to choose it; Send answers with the choices, such as
// "1A, 2B, 3A", the form the Activity page sends. The choices are kept
// nowhere but in the buttons: each carries them as they stand after its tap.
export class QuestionRows implements QuestionButtons {
	readonly #place: ProjectQuestion;
	readonly #questions: readonly NumberedQuestion[];
	readonly #hasAllPreferences: boolean;

	constructor(setup: QuestionRowsSetup) {
		this.#place = setup.place;
		this.#questions = setup.questions;
		this.#hasAllPreferences = setup.hasAllPreferences;
	}

	// Chosen at first: each question's first option whose line holds the mark.
	findKeyboard(): InlineKeyboard {
		const choices = this.#questions
			.map(({ firstPreferred }) => firstPreferred ?? NO_CHOICE)
			.join("");
		return this.#keyboardFor(choices);
	}

	// Of the letters, only Z answers at once.
	findMeaning(tapped: TappedChoice): TapMeaning | undefined {
		if (tapped.mark === "o") {
			return tapped.letter === ALL_PREFERENCES && this.#hasAllPreferences
				? { kind: "answer", answer: ALL_PREFERENCES }
				: undefined;
		}
		if (!this.#areChoices(tapped.choices)) {
			return undefined;
		}
		return tapped.mark === "c"
			? { kind: "choose", keyboard: this.#keyboardFor(tapped.choices) }
			: this.#sent(tapped.choices);
	}

	// One character for each question: an option of its own, or none.
	#areChoices(choices: string): boolean {
		return (
			choices.length === this.#questions.length &&
			this.#questions.every(({ letters }, place) => {
				const choice = choices.charAt(place);
				return choice === NO_CHOICE || letters.includes(choice);
			})
		);
	}

	#sent(choices: string): TapMeaning {
		const missing = this.#questions.find(
			(_question, place) => choices.charAt(place) === NO_CHOICE,
		);
		return missing === undefined
			? { kind: "answer", answer: this.#chosen(choices).join(ANSWER_SEPARATOR) }
			: {
					kind: "say",
					text: `Choose an option for question ${missing.number} first.`,
				};
	}

	#keyboardFor(choices: string): InlineKeyboard {
		const rows = this.#questions.map((question, place) =>
			this.#rowOf(question, { choices, place }),
		);
		return { inline_keyboard: [...rows, this.#lastRow(choices)] };
	}

	// Each button carries the choices with its own letter in its question's
	// place.
	#rowOf(
		{ number, letters }: NumberedQuestion,
		{ choices, place }: QuestionPlace,
	): InlineButton[] {
		return letters.map((letter) => {
			const isChosen = choices.charAt(place) === letter;
			const text = `${number}${letter}`;
			const chosenAfterTap = `${choices.slice(0, place)}${letter}${choices.slice(place + 1)}`;
			return {
				text: isChosen ? `${CHOSEN_MARK}${text}` : text,
				callback_data: this.#choicesData("c", chosenAfterTap),
				...(isChosen ? GREEN : {}),
			};
		});
	}

	// Z has no colour. Send is blue once every question has a choice.
	#lastRow(choices: string): InlineButton[] {
		const chosen = this.#chosen(choices);
		const send = {
			text:
				chosen.length === 0 ? SEND : `${SEND} ${chosen.join(ANSWER_SEPARATOR)}`,
			callback_data: this.#choicesData("s", choices),
			...(chosen.length === this.#questions.length ? BLUE : {}),
		};
		const allPreferences = {
			text: ALL_PREFERENCES,
			callback_data: letterData(this.#place, ALL_PREFERENCES),
		};
		return this.#hasAllPreferences ? [allPreferences, send] : [send];
	}

	// Such as "1A", for each question with a choice, in their order.
	#chosen(choices: string): readonly string[] {
		return this.#questions.flatMap(({ number }, place) => {
			const choice = choices.charAt(place);
			return choice === NO_CHOICE ? [] : [`${number}${choice}`];
		});
	}

	#choicesData(mark: ChoicesMark, choices: string): string {
		return choicesData(mark, this.#place, choices);
	}
}

// Where a question stands among the choices.
type QuestionPlace = { readonly choices: string; readonly place: number };
