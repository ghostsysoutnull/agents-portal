// The longest excerpt that is not cut, in characters.
const EXCERPT_LENGTH = 140;

const LIST_MARK = "- ";

const CUT_MARK = "…";

// The first line of a text that is not blank, trimmed, without the mark of a
// list's entry, and cut to 140 characters. Undefined for a text of blank
// lines alone.
export function excerptOf(text: string): string | undefined {
	const firstLine = text
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line !== "");
	return firstLine === undefined ? undefined : cut(withoutListMark(firstLine));
}

function withoutListMark(line: string): string {
	return line.startsWith(LIST_MARK)
		? line.slice(LIST_MARK.length).trimStart()
		: line;
}

// Counted as Array.from counts characters, so that none is cut in two.
function cut(line: string): string {
	const characters = Array.from(line);
	if (characters.length <= EXCERPT_LENGTH) {
		return line;
	}
	const kept = characters.slice(0, EXCERPT_LENGTH - CUT_MARK.length);
	return `${kept.join("").trimEnd()}${CUT_MARK}`;
}
