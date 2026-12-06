import type { FindingAnswer, NoteAnswer, WorkItemLine } from "./answers.ts";

// The pieces every plain-text answer is written from.

export function writeItemLine({ id, kind, title }: WorkItemLine): string {
	return `${id} ${kind}: ${title}`;
}

// A section of lines under a heading, or the heading with "none".
export function writeSection(
	heading: string,
	lines: readonly string[],
): string[] {
	return lines.length === 0
		? [`${heading}: none`]
		: [`${heading}:`, ...lines.map((line) => `- ${line}`)];
}

export function writeNote({ text, actor }: NoteAnswer): string {
	const author =
		actor.kind === "session" ? `session ${actor.session}` : "API caller";
	return writeLabelled(author, text);
}

const LINE_BREAK = /\r\n|\r|\n/;

const LINE_BREAKS_AT_END = /(\r\n|\r|\n)+$/;

// Two spaces more than the line of the label.
const INDENT = "  ";

// A text after its label: on the label's line when it is one line, else
// indented under it, so the reader sees where the text ends.
export function writeLabelled(label: string, text: string): string {
	const lines = splitLines(text);
	const [firstLine] = lines;
	if (lines.length === 1) {
		return `${label}: ${firstLine}`;
	}
	return writeIndented(label, lines);
}

// A list, such as a section of a handoff: always indented under its label,
// since a list reads badly behind it. An empty one, or one of nothing but
// blanks, says "none" on the label's line.
export function writeListUnder(label: string, text: string): string {
	if (text.trim() === "") {
		return `${label}: none`;
	}
	return writeIndented(label, splitLines(text));
}

function splitLines(text: string): string[] {
	return text.replace(LINE_BREAKS_AT_END, "").split(LINE_BREAK);
}

function writeIndented(label: string, lines: readonly string[]): string {
	return [`${label}:`, ...lines.map(indent)].join("\n");
}

function indent(line: string): string {
	return line.trim() === "" ? "" : `${INDENT}${line}`;
}

// Such as: 1 fault, found by reviewer, counts against developer: A held claim
// is not refused.
export function writeFinding(finding: FindingAnswer): string {
	const { number, foundBy, countsAgainst, text } = finding;
	const against =
		countsAgainst === undefined ? "" : `, counts against ${countsAgainst}`;
	return `${number} ${writeOutcome(finding)}, found by ${foundBy}${against}: ${text}`;
}

export function writeOutcome({ rejected }: FindingAnswer): string {
	return rejected === true ? "rejected" : "fault";
}
