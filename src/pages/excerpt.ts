// The longest excerpt that is not cut, in characters.
const EXCERPT_LENGTH = 140;

const LIST_MARK = "- ";

const CUT_MARK = "…";

const LINE_BREAK = /\r\n|\r|\n/g;

// The first words of a text, cut to 140 characters. Undefined for a text of
// blank lines alone.
export function excerptOf(text: string): string | undefined {
	const firstWords = firstWordsOf(text);
	return firstWords === undefined
		? undefined
		: cutTo(firstWords, EXCERPT_LENGTH);
}

// The first line of a text that is not blank, trimmed, without the mark of a
// list's entry. Undefined for a text of blank lines alone.
export function firstWordsOf(text: string): string | undefined {
	const firstLine = firstFilledLineOf(text);
	return firstLine === undefined ? undefined : withoutListMark(firstLine);
}

// The first line of a text that is not blank, trimmed. Undefined for a text
// of blank lines alone.
export function firstFilledLineOf(text: string): string | undefined {
	return text
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line !== "");
}

// A text whole, its line breaks as spaces.
export function oneLineOf(text: string): string {
	return text.replace(LINE_BREAK, " ");
}

function withoutListMark(line: string): string {
	return line.startsWith(LIST_MARK)
		? line.slice(LIST_MARK.length).trimStart()
		: line;
}

// A line of more than so many characters is cut to one fewer, with its end
// trimmed, and "…". Counted as Array.from counts characters, so that none is
// cut in two.
export function cutTo(line: string, longest: number): string {
	const characters = Array.from(line);
	if (characters.length <= longest) {
		return line;
	}
	const kept = characters.slice(0, longest - CUT_MARK.length);
	return `${kept.join("").trimEnd()}${CUT_MARK}`;
}
