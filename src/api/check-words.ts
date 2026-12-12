import { z } from "zod";

// A schema as zod checks with it.
export type Checker = z.core.$ZodType;

// What only wraps another schema, for what comes in: optional, nullable, a
// default, and a pipe, such as a transform's, read on its input side.
export function findWrapped(checker: Checker): Checker | undefined {
	if (
		checker instanceof z.ZodOptional ||
		checker instanceof z.ZodNullable ||
		checker instanceof z.ZodDefault
	) {
		return checker.unwrap();
	}
	return checker instanceof z.ZodPipe ? checker.in : undefined;
}

// The words of a schema's own checks, such as a title's "a title is one
// line", through what wraps it and into the entries of a list. An object's
// fields are not its own: the words of an object are those of its rules
// across fields.
export function checkWordsOf(checker: Checker): readonly string[] {
	const own = (checker._zod.def.checks ?? []).flatMap(wordsOf);
	const inner =
		findWrapped(checker) ??
		(checker instanceof z.ZodArray ? checker.element : undefined);
	return inner === undefined ? own : [...own, ...checkWordsOf(inner)];
}

// zod keeps the words given to a check as a function of the issue it
// raises. Words given as text ignore the issue, so none is handed; words
// made from the issue cannot be read without one, and are left out.
function wordsOf(check: z.core.$ZodCheck<never>): readonly string[] {
	const words = findWordsWithoutIssue(check);
	if (typeof words === "string") {
		return [words];
	}
	return words?.message === undefined ? [] : [words.message];
}

function findWordsWithoutIssue(
	check: z.core.$ZodCheck<never>,
): ReturnType<z.core.$ZodErrorMap> {
	try {
		return check._zod.def.error?.(undefined as never);
	} catch {
		return undefined;
	}
}
