import type { ProjectQuestion } from "./call-failure-lines.ts";
import {
	ALL_PREFERENCES,
	type NumberedQuestion,
	OptionLines,
} from "./option-lines.ts";
import { PassedRow } from "./passed-row.ts";
import type { QuestionButtons } from "./question-buttons.ts";
import { QuestionRows } from "./question-rows.ts";
import { TextRow } from "./text-row.ts";

// A text with fewer numbered questions has one row.
const FEWEST_QUESTIONS_IN_ROWS = 2;

// The most numbered questions that get rows, and the most buttons a row
// from the text has: beyond them the buttons are the options passed.
const MOST_QUESTIONS_IN_ROWS = 8;
const MOST_BUTTONS_IN_A_ROW = 8;

// A question, by its number, with what it was asked with, as the record and
// the REST API both give it.
export type AskedWith = {
	readonly number: number;
	// Whole, also when its message shows it cut.
	readonly text: string;
	readonly options: readonly string[];
};

// The buttons a question of the project has, read from its text: rows for
// several numbered questions, one row of letters for its option lines, or
// else one row of the options the agent passed.
export function buttonsOfQuestion(
	project: string,
	{ number, text, options }: AskedWith,
): QuestionButtons {
	const place: ProjectQuestion = { project, question: number };
	const lines = new OptionLines(text);
	const questions = lines.numberedQuestions();
	if (fitsRows(questions)) {
		const hasAllPreferences = lines.hasLetter(ALL_PREFERENCES);
		return new QuestionRows({ place, questions, hasAllPreferences });
	}
	if (fitsOneRow(questions, lines)) {
		return new TextRow(place, lines);
	}
	return new PassedRow({ place, options, lines });
}

function fitsRows(questions: readonly NumberedQuestion[]): boolean {
	return (
		questions.length >= FEWEST_QUESTIONS_IN_ROWS &&
		questions.length <= MOST_QUESTIONS_IN_ROWS &&
		questions.every(({ letters }) => letters.length <= MOST_BUTTONS_IN_A_ROW)
	);
}

function fitsOneRow(
	questions: readonly NumberedQuestion[],
	lines: OptionLines,
): boolean {
	const { length } = lines.letters();
	return (
		questions.length < FEWEST_QUESTIONS_IN_ROWS &&
		length >= 1 &&
		length <= MOST_BUTTONS_IN_A_ROW
	);
}
