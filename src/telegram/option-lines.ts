// An option line and a numbered line, told as the Activity page tells them,
// in src/pages/question-dialog-script.ts.
const OPTION_LINE = /^\s*([A-Z])\.\s/;
const NUMBERED_LINE = /^\s*([0-9]+)\.\s/;

// What marks the option the asker prefers.
const PREFERRED_MARK = "⭐";

// The option that stands for all the asker's preferences.
export const ALL_PREFERENCES = "Z";

// An option line: its letter, the number of the numbered line last seen
// above it, as written, or none, and whether it holds the mark.
type OptionLine = {
	readonly letter: string;
	readonly number: string | undefined;
	readonly isPreferred: boolean;
};

// A numbered question of the text: its number as written, its options'
// letters, and the first of them whose line holds the mark, when one does.
export type NumberedQuestion = {
	readonly number: string;
	readonly letters: readonly string[];
	readonly firstPreferred?: string;
};

// The option lines of a question's text, read as the dialog on the Activity
// page reads them with linesOf and questionNumbersOf.
export class OptionLines {
	readonly #lines: readonly OptionLine[];

	constructor(text: string) {
		this.#lines = optionLinesOf(text);
	}

	// Those with an option line other than Z under them, each once, in the
	// order of the numbers as numbers. The sort keeps "1" and "01" in the
	// order of the text.
	numberedQuestions(): readonly NumberedQuestion[] {
		const numbered = this.#lines.filter(
			({ letter, number }) =>
				letter !== ALL_PREFERENCES && number !== undefined,
		);
		const numbers = distinct(numbered.map(({ number = "" }) => number));
		return numbers
			.toSorted((one, other) => Number(one) - Number(other))
			.map((number) =>
				numberedQuestionOf(
					number,
					numbered.filter((line) => line.number === number),
				),
			);
	}

	// Every option's letter, Z among them, each once, in the order of the
	// text.
	letters(): readonly string[] {
		return distinct(this.#lines.map(({ letter }) => letter));
	}

	hasLetter(letter: string): boolean {
		return this.#lines.some((line) => line.letter === letter);
	}

	// An option is preferred when a line of its letter holds the mark, or,
	// when no option line does, it is the one for all the preferences.
	isPreferred(option: string): boolean {
		const preferred = this.#lines.filter(({ isPreferred }) => isPreferred);
		return preferred.length === 0
			? option === ALL_PREFERENCES
			: preferred.some(({ letter }) => letter === option);
	}
}

export function isOptionLine(line: string): boolean {
	return OPTION_LINE.test(line);
}

export function isNumberedLine(line: string): boolean {
	return NUMBERED_LINE.test(line);
}

function optionLinesOf(text: string): readonly OptionLine[] {
	let number: string | undefined;
	const lines: OptionLine[] = [];
	for (const line of text.split("\n")) {
		number = NUMBERED_LINE.exec(line)?.[1] ?? number;
		const letter = OPTION_LINE.exec(line)?.[1];
		if (letter !== undefined) {
			lines.push({
				letter,
				number,
				isPreferred: line.includes(PREFERRED_MARK),
			});
		}
	}
	return lines;
}

// A letter on two lines of the question is one option, preferred when any of
// its lines holds the mark.
function numberedQuestionOf(
	number: string,
	lines: readonly OptionLine[],
): NumberedQuestion {
	const letters = distinct(lines.map(({ letter }) => letter));
	const firstPreferred = letters.find((option) =>
		lines.some(({ letter, isPreferred }) => letter === option && isPreferred),
	);
	return firstPreferred === undefined
		? { number, letters }
		: { number, letters, firstPreferred };
}

function distinct(values: readonly string[]): readonly string[] {
	return [...new Set(values)];
}
