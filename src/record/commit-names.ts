// The ids of the project's work items that a commit's whole message names,
// each once, in the order they appear: the key as written, a hyphen and a
// number that does not start with 0, with no letter, digit or hyphen directly
// before it and no letter or digit directly after it.
export function idsNamedIn(message: string, project: string): string[] {
	const named = new RegExp(
		`(?<![A-Za-z0-9-])${project}-[1-9][0-9]*(?![A-Za-z0-9])`,
		"g",
	);
	return [...new Set(message.match(named) ?? [])];
}
