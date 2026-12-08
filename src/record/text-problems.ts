// The rules a text field is judged by. A field's rules are judged in order,
// and the first that applies is the one named.

const NAME_LIMIT = 100;
const TEXT_LIMIT = 500;
const SESSION_NAME_LIMIT = 30;

// Answers what is wrong with a field's value, or undefined when nothing is.
export type ProblemFinder = (value: string) => string | undefined;

export const findEmpty: ProblemFinder = (value) =>
	value.length === 0 ? "it is empty" : undefined;

export function findTooLong(limit: number): ProblemFinder {
	return (value) =>
		value.length > limit
			? `it is ${value.length} characters long and the limit is ${limit}`
			: undefined;
}

const findLineBreak: ProblemFinder = (value) =>
	/[\r\n]/.test(value) ? "it has a line break" : undefined;

// The control characters and the two separators that break a line.
// biome-ignore lint/suspicious/noControlCharactersInRegex: these are the characters it looks for.
const UNSHOWABLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

const findUnshowable: ProblemFinder = (value) =>
	UNSHOWABLE.test(value)
		? "it has a character that cannot be shown"
		: undefined;

const findSpaceAtEdge: ProblemFinder = (value) =>
	/^\s|\s$/.test(value) ? "it starts or ends with a space" : undefined;

const findQuotationMark: ProblemFinder = (value) =>
	value.includes('"') ? "it has a quotation mark" : undefined;

// A name, such as who found a finding: one short line, with no space at
// either edge.
export const NAME_PROBLEMS: readonly ProblemFinder[] = [
	findEmpty,
	findTooLong(NAME_LIMIT),
	findLineBreak,
	findSpaceAtEdge,
];

// A session's name, written between quotation marks and on a terminal's tab.
export const SESSION_NAME_PROBLEMS: readonly ProblemFinder[] = [
	findEmpty,
	findTooLong(SESSION_NAME_LIMIT),
	findLineBreak,
	findUnshowable,
	findSpaceAtEdge,
	findQuotationMark,
];

// A text of one line, such as a finding's.
export const LINE_TEXT_PROBLEMS: readonly ProblemFinder[] = [
	findEmpty,
	findTooLong(TEXT_LIMIT),
	findLineBreak,
];

export function findFirstProblem(
	value: string,
	problemFinders: readonly ProblemFinder[],
): string | undefined {
	for (const findProblem of problemFinders) {
		const problem = findProblem(value);
		if (problem !== undefined) {
			return problem;
		}
	}
	return undefined;
}
