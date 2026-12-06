import { type Html, html } from "./html.ts";

const LIST_ENTRY = "- ";

// How the two kinds of line of a text are written, each by itself.
export type LineWriters = {
	readonly entry: (text: string) => Html | string;
	readonly paragraph: (text: string) => Html | string;
};

// Each line as it is, escaped.
export const PLAIN_LINES: LineWriters = {
	entry: (text) => text,
	paragraph: (text) => text,
};

// The rule for lines: a line that starts with "- " is an entry of a list, shown
// without the "- ", and entries that follow one another are one list. Any
// other line is a paragraph of its own, and a blank one only parts what comes
// before it from what comes after.
export function linesText(
	lines: readonly string[],
	writers: LineWriters,
): Html {
	const blocks: Html[] = [];
	let entries: string[] = [];
	for (const line of lines) {
		if (isListEntry(line)) {
			entries.push(line.slice(LIST_ENTRY.length));
			continue;
		}
		blocks.push(listOf(entries, writers));
		entries = [];
		if (!isBlank(line)) {
			blocks.push(html`<p class="text">${writers.paragraph(line)}</p>\n`);
		}
	}
	return html`${blocks}${listOf(entries, writers)}`;
}

// Nothing for no entries.
function listOf(entries: readonly string[], writers: LineWriters): Html {
	if (entries.length === 0) {
		return html``;
	}
	return html`<ul>${entries.map((entry) => html`<li>${writers.entry(entry)}</li>\n`)}</ul>\n`;
}

export function isListEntry(line: string): boolean {
	return line.startsWith(LIST_ENTRY);
}

// Empty, or of white space only, tabs included.
export function isBlank(text: string): boolean {
	return text.trim() === "";
}
