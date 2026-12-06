// The rules a text field is judged by. A field's rules are judged in order,
// and the first that applies is the one named.

const NAME_LIMIT = 100;
const TEXT_LIMIT = 500;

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

const findSpaceAtEdge: ProblemFinder = (value) =>
	/^\s|\s$/.test(value) ? "it starts or ends with a space" : undefined;

// A name, such as who found a finding: one short line, with no space at
// either edge.
export const NAME_PROBLEMS: readonly ProblemFinder[] = [
	findEmpty,
	findTooLong(NAME_LIMIT),
	findLineBreak,
	findSpaceAtEdge,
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
