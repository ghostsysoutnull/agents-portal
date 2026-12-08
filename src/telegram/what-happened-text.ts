import { type FormattedText, joined, styled } from "./formatted-text.ts";
import type { EntryLines } from "./telegram-lines.ts";

export const MORE_HAPPENED_LINE =
	"Some things that happened were not sent. The Activity page has them.";

const BLANK_LINE = "\n\n";

// The project, as its key and name.
export type ProjectName = { readonly key: string; readonly name: string };

// The message for what happened in a project: the project in bold, then the
// entries in the order given, each apart from the next by a blank line, and
// last, in italic, the line that says some were not sent. Who stands above its
// lines each time it changes from the entry before, and never when nobody.
export function whatHappenedText(
	{ key, name }: ProjectName,
	entries: readonly EntryLines[],
	moreHappened: boolean,
): FormattedText {
	const parts = [
		styled("bold", `${key} · ${name}`),
		...withWho(entries),
		...(moreHappened ? [styled("italic", MORE_HAPPENED_LINE)] : []),
	];
	return joined(parts, BLANK_LINE);
}

function withWho(entries: readonly EntryLines[]): FormattedText[] {
	return entries.map(({ who, lines }, index) => {
		const changed = who !== entries[index - 1]?.who;
		return changed && who !== ""
			? joined([styled("bold", who), lines], "\n")
			: lines;
	});
}
