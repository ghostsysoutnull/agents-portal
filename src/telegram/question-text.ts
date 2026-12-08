import {
	type FormattedText,
	joined,
	plain,
	styled,
	withStyleOver,
} from "./formatted-text.ts";

// An option line and a numbered line, told as the Activity page tells them.
const OPTION_LINE = /^\s*([A-Z])\.\s/;
const NUMBERED_LINE = /^\s*[0-9]+\.\s/;

// What marks the option the asker prefers.
const PREFERRED_MARK = "⭐";

// The option that stands for all the asker's preferences.
const ALL_PREFERENCES = "Z";

// The text of a question as the asker wrote it, and the options it was asked
// with: how it is styled, and which option is the one to choose.
export class QuestionText {
	readonly #text: string;
	readonly #lines: readonly string[];
	readonly #options: readonly string[];

	constructor(text: string, options: readonly string[]) {
		this.#text = text;
		this.#lines = text.split("\n");
		this.#options = options;
	}

	// Each option line in a quote of its own, with its letter and full stop in
	// bold, and a blank line after a line that stands right above one. Each
	// numbered line is in bold. A question with no options, or with no option
	// line in its text, is plain.
	styled(): FormattedText {
		return this.#options.length === 0 || !this.#lines.some(isOptionLine)
			? plain(this.#text)
			: joined(this.#lines.map(styledLineAbove), "\n");
	}

	// The option whose line holds the mark, or, when no line does, the one for
	// all the preferences.
	isPreferred(option: string): boolean {
		const preferred = this.#preferredLetters();
		return preferred.length === 0
			? option === ALL_PREFERENCES
			: preferred.includes(option);
	}

	#preferredLetters(): readonly string[] {
		return this.#lines
			.filter((line) => line.includes(PREFERRED_MARK))
			.map((line) => OPTION_LINE.exec(line)?.[1])
			.filter((letter) => letter !== undefined);
	}
}

// The line, and an empty line after it when it is not blank and the next line
// is an option line.
function styledLineAbove(
	line: string,
	index: number,
	lines: readonly string[],
): FormattedText {
	const above =
		line.trim() !== "" &&
		!isOptionLine(line) &&
		isOptionLine(lines[index + 1] ?? "");
	return above ? joined([styledLine(line), plain("")], "\n") : styledLine(line);
}

function isOptionLine(line: string): boolean {
	return OPTION_LINE.test(line);
}

function styledLine(line: string): FormattedText {
	if (isOptionLine(line)) {
		return quotedOption(line);
	}
	return NUMBERED_LINE.test(line) ? styled("bold", line) : plain(line);
}

// The letter and the full stop after it are in bold, inside the quote.
function quotedOption(line: string): FormattedText {
	const letterAt = line.search(/\S/);
	return withStyleOver(styled("blockquote", line), {
		type: "bold",
		offset: letterAt,
		length: "A.".length,
	});
}
