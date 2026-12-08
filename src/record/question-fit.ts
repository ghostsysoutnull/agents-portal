import { QuestionDoesNotFitError } from "./question-does-not-fit-error.ts";

// What fits a question and an answer. A character is a UTF-16 code unit, as
// JavaScript counts a string's length.

const TEXT_LIMIT = 10_000;
const OPTIONS_LIMIT = 8;
const OPTION_LIMIT = 10;
const ANSWER_LIMIT = 2_000;

export const HAS_NON_WHITE_SPACE = /\S/;
const HAS_LINE_BREAK = /[\r\n]/;

export type QuestionAsked = {
	readonly text: string;
	readonly options: readonly string[];
};

// The checks come in this order, and of several options that do not fit the
// first in the order given is the one named.
export function requireQuestionFits({ text, options }: QuestionAsked): void {
	requireTextFits(text);
	requireOptionCountFits(options);
	options.forEach(requireOptionFits);
	requireNoOptionTwice(options);
}

export function requireAnswerFits(answer: string): void {
	if (!HAS_NON_WHITE_SPACE.test(answer)) {
		throw new QuestionDoesNotFitError(
			"The answer is empty: write the answer the human gave.",
		);
	}
	if (answer.length > ANSWER_LIMIT) {
		throw new QuestionDoesNotFitError(
			`The answer is ${counted(answer.length)} characters long and the limit is ${counted(ANSWER_LIMIT)}: shorten it.`,
		);
	}
}

function requireTextFits(text: string): void {
	if (!HAS_NON_WHITE_SPACE.test(text)) {
		throw new QuestionDoesNotFitError(
			"The question's text is empty: write the question.",
		);
	}
	if (text.length > TEXT_LIMIT) {
		throw new QuestionDoesNotFitError(
			`The question's text is ${counted(text.length)} characters long and the limit is ${counted(TEXT_LIMIT)}: shorten it.`,
		);
	}
}

function requireOptionCountFits(options: readonly string[]): void {
	if (options.length > OPTIONS_LIMIT) {
		throw new QuestionDoesNotFitError(
			`A question has at most ${counted(OPTIONS_LIMIT)} options, and this one has ${counted(options.length)}.`,
		);
	}
}

function requireOptionFits(option: string): void {
	const fits =
		option.length <= OPTION_LIMIT &&
		HAS_NON_WHITE_SPACE.test(option) &&
		!HAS_LINE_BREAK.test(option);
	if (!fits) {
		throw new QuestionDoesNotFitError(
			`An option is 1 to ${counted(OPTION_LIMIT)} characters on one line, and "${option}" is not.`,
		);
	}
}

function requireNoOptionTwice(options: readonly string[]): void {
	const givenTwice = options.find(
		(option, place) => options.indexOf(option) !== place,
	);
	if (givenTwice !== undefined) {
		throw new QuestionDoesNotFitError(
			`The option "${givenTwice}" is given twice.`,
		);
	}
}

// With a comma between the thousands, such as 10,001.
export function counted(count: number): string {
	return count.toLocaleString("en-US");
}
