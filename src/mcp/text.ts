import type { NoteAnswer, WorkItemLine } from "./answers.ts";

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
	return `${author}: ${text}`;
}
