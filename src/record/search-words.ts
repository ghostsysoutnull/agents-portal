const WHITE_SPACE = /\s+/;

// The same rule as the texts read back by the tools split their lines with.
// It is written here too because the record cannot import from the MCP layer.
const LINE_BREAK = /\r\n|\r|\n/;

// A text a search looks at, already split into its lines, and the part of a
// work item or a handoff it is.
export type SearchedText<Where> = {
	readonly where: Where;
	readonly lines: readonly string[];
};

export type FoundLine<Where> = {
	readonly where: Where;
	readonly line: string;
};

// The words of a search text, and the rule by which a line holds them: every
// word, each as a part of the line, with no regard to capitals. A word stands
// for itself: no sign in it is read as a pattern.
export class SearchWords {
	readonly #words: readonly string[];

	constructor(text: string) {
		this.#words = text
			.toLowerCase()
			.split(WHITE_SPACE)
			.filter((word) => word !== "");
	}

	// The first line of the texts, in their order, that holds every word,
	// without the white space around it. A text with no word finds none.
	findLine<Where>(
		texts: readonly SearchedText<Where>[],
	): FoundLine<Where> | undefined {
		for (const { where, lines } of texts) {
			const line = lines.find((candidate) => this.#isHeldBy(candidate));
			if (line !== undefined) {
				return { where, line: line.trim() };
			}
		}
		return undefined;
	}

	#isHeldBy(line: string): boolean {
		const lowered = line.toLowerCase();
		return (
			this.#words.length > 0 &&
			this.#words.every((word) => lowered.includes(word))
		);
	}
}

export function linesOf(text: string): string[] {
	return text.split(LINE_BREAK);
}
