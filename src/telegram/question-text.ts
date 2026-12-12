import { type FormattedText, joined, plain, styled } from "./formatted-text.ts";
import { isNumberedLine, isOptionLine } from "./option-lines.ts";

// The text of a question as the asker wrote it, styled.
export class QuestionText {
	readonly #text: string;
	readonly #lines: readonly string[];

	constructor(text: string) {
		this.#text = text;
		this.#lines = text.split("\n");
	}

	// Each option line in a grey block of code of its own, and a blank line
	// after a line that stands right above one. Each numbered line is in
	// bold. A text with no option line is plain, whatever options the agent
	// passed.
	styled(): FormattedText {
		return this.#lines.some(isOptionLine)
			? joined(this.#lines.map(styledLineAbove), "\n")
			: plain(this.#text);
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

function styledLine(line: string): FormattedText {
	if (isOptionLine(line)) {
		return styled("pre", line);
	}
	return isNumberedLine(line) ? styled("bold", line) : plain(line);
}
