import type { TitledThing } from "../record/titled-things.ts";

// How an answer names a slice or an epic beside something else: by its
// number and its title alone.
export function numberAndTitle({ number, title }: TitledThing): object {
	return { number, title };
}

// Of the things, those that one of the numbers names, in the things' order,
// each once, by their number and their title.
export function namedAmong(
	things: readonly TitledThing[],
	numbers: readonly (number | undefined)[],
): object[] {
	const named = new Set(numbers);
	return things.filter(({ number }) => named.has(number)).map(numberAndTitle);
}
