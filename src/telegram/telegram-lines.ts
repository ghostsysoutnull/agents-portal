import type {
	ActivityEntry,
	NamedWorkItem,
	NoteEntry,
} from "../pages/activity-answer.ts";
import { cutTo, firstWordsOf } from "../pages/excerpt.ts";
import { FeedLines } from "../pages/feed-lines.ts";
import { plainTextOf } from "../pages/html.ts";

// The longest line sent, in characters, counted as the page counts.
const LONGEST_LINE = 300;

const SECOND_LINE_INDENT = "   ";

// The text sent to Telegram for an entry of a project's feed: one line, such
// as "AP · session 21 claimed AP-104 (The design of the Telegram switch)",
// with who and the sentence the Activity page shows, as plain text. A finish
// has a second line with the first words of its closing note, and a handoff
// one with the first words of its "done".
export class TelegramLines {
	readonly #project: string;
	readonly #feedLines: FeedLines;

	constructor(project: string) {
		this.#project = project;
		this.#feedLines = new FeedLines(project);
	}

	// The entry that follows it in the feed, the next older one, holds a
	// finish's closing note, recorded with the finish a moment before it.
	write(entry: ActivityEntry, nextOlder: ActivityEntry | undefined): string {
		const firstLine = cutTo(this.#firstLineOf(entry), LONGEST_LINE);
		const firstWords = findSaidWith(entry, nextOlder);
		if (firstWords === undefined) {
			return firstLine;
		}
		const secondLine = cutTo(
			`${SECOND_LINE_INDENT}${firstWords}`,
			LONGEST_LINE,
		);
		return `${firstLine}\n${secondLine}`;
	}

	// Where the page shows nobody, as for a push, the line has nobody.
	#firstLineOf(entry: ActivityEntry): string {
		const line = this.#feedLines.write(entry);
		const who = plainTextOf(line.who);
		const said = plainTextOf(line.sentence);
		return who === ""
			? `${this.#project} · ${said}`
			: `${this.#project} · ${who} ${said}`;
	}
}

function findSaidWith(
	entry: ActivityEntry,
	nextOlder: ActivityEntry | undefined,
): string | undefined {
	if (entry.what === "session-handed-off") {
		return entry.done === undefined ? undefined : firstWordsOf(entry.done);
	}
	if (entry.what === "item-finished" && isClosingNote(nextOlder, entry)) {
		return nextOlder.text === undefined
			? undefined
			: firstWordsOf(nextOlder.text);
	}
	return undefined;
}

// A note of the same work item, by the same session.
function isClosingNote(
	candidate: ActivityEntry | undefined,
	finish: NamedWorkItem & { readonly session?: number },
): candidate is ActivityEntry & NoteEntry {
	return (
		candidate?.what === "note-added" &&
		candidate.item === finish.item &&
		candidate.session === finish.session
	);
}
