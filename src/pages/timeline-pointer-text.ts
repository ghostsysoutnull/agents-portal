const POINTER_TEXT_LIMIT = 140;

// The first 140 characters of a text, for under the pointer.
export function firstCharacters(text: string): string {
	return [...text].slice(0, POINTER_TEXT_LIMIT).join("");
}

// The first line of a text, without the white space at its start, so that it
// is never empty unless the text is white space alone.
export function firstLineOf(text: string): string {
	const [line = ""] = text.trim().split(/\r?\n/);
	return firstCharacters(line);
}
