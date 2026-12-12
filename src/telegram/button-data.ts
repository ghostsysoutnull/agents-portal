import type { ProjectQuestion } from "./call-failure-lines.ts";

// What a question's button carries, its callback_data, as
// "<mark>:<key>:<number>:<what>", with the project's key as the API allows
// it. Each meaning has a mark of its own, so that a button of a message sent
// before a meaning was added still means what it meant:
// - "q", an option the agent passed, by its place from 0;
// - "o", an option line's letter, which answers at once;
// - "c", the choices after a tap on an option of the rows;
// - "s", the choices as they stand, which Send answers with.
// The choices have one character for each numbered question, in their
// order: the letter chosen, or "-" for none.
const PASSED_OPTION = /^q:([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([0-7])$/;
const LETTER = /^o:([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([A-Z])$/;
const CHOICES = /^([cs]):([A-Z][A-Z0-9]{1,9}):([1-9][0-9]{0,8}):([A-Z-]{2,8})$/;

// The character of a numbered question with no choice.
export const NO_CHOICE = "-";

export type ChoicesMark = "c" | "s";

// A tap on a button that answers with a letter or changes the choices.
export type TappedChoice =
	| { readonly mark: "o"; readonly letter: string }
	| { readonly mark: ChoicesMark; readonly choices: string };

// What a tap's data names: the question, and the button.
export type TappedButton = ProjectQuestion &
	({ readonly mark: "q"; readonly place: number } | TappedChoice);

export function passedOptionData(
	{ project, question }: ProjectQuestion,
	place: number,
): string {
	return `q:${project}:${question}:${place}`;
}

export function letterData(
	{ project, question }: ProjectQuestion,
	letter: string,
): string {
	return `o:${project}:${question}:${letter}`;
}

export function choicesData(
	mark: ChoicesMark,
	{ project, question }: ProjectQuestion,
	choices: string,
): string {
	return `${mark}:${project}:${question}:${choices}`;
}

// Undefined when the data is missing or passes none of the three.
export function findTappedButton(
	data: string | undefined,
): TappedButton | undefined {
	if (data === undefined) {
		return undefined;
	}
	return findPassedOption(data) ?? findLetter(data) ?? findChoices(data);
}

function findPassedOption(data: string): TappedButton | undefined {
	const [, project = "", question = "", place = ""] =
		PASSED_OPTION.exec(data) ?? [];
	return project === ""
		? undefined
		: { project, question: Number(question), mark: "q", place: Number(place) };
}

function findLetter(data: string): TappedButton | undefined {
	const [, project = "", question = "", letter = ""] = LETTER.exec(data) ?? [];
	return project === ""
		? undefined
		: { project, question: Number(question), mark: "o", letter };
}

function findChoices(data: string): TappedButton | undefined {
	const [, mark, project = "", question = "", choices = ""] =
		CHOICES.exec(data) ?? [];
	return mark === "c" || mark === "s"
		? { project, question: Number(question), mark, choices }
		: undefined;
}
