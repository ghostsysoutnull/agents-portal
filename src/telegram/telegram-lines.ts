import type {
	ActivityEntry,
	MessageEntry,
	NamedWorkItem,
	NoteEntry,
} from "../pages/activity-answer.ts";
import { cutTo, firstWordsOf } from "../pages/excerpt.ts";
import { FeedLines } from "../pages/feed-lines.ts";
import { FeedSentences } from "../pages/feed-sentences.ts";
import { plainTextOf } from "../pages/html.ts";
import {
	type FormattedText,
	joined,
	plain,
	styled,
	withStyleOver,
} from "./formatted-text.ts";

// The longest line sent, in characters, counted as the page counts.
const LONGEST_LINE = 300;

// The mark each kind of entry that is sent starts its line with. The other
// kinds are never sent, and their lines have no mark.
const MARKS: Readonly<Partial<Record<ActivityEntry["what"], string>>> = {
	"session-took-lead": "👋",
	"session-handed-off": "🏁",
	"session-found-dead": "⚠️",
	"session-came-back": "↩️",
	"item-claimed": "▶️",
	"item-finished": "✅",
	"defect-filed": "🐞",
	"push-recorded": "⬆️",
	"message-sent": "💬",
};

export function isSentKind(what: ActivityEntry["what"]): boolean {
	return what in MARKS;
}

// What is sent for an entry of a project's feed: who did it, such as
// "Session 21", which stands once above the lines of that who, and its lines.
// Who is empty where the page shows nobody, as for a push.
export type EntryLines = {
	readonly who: string;
	readonly lines: FormattedText;
};

// The lines of an entry: a line such as "▶️ claimed AP-104 (The design of the
// Telegram switch)", with the sentence the Activity page shows as plain text
// and the work item's id in monospace. A finish has under it a quote with the
// first words of its closing note, and a handoff one with the first words of
// its "done". A message has its whole text under it, in a quote that is open.
export class TelegramLines {
	readonly #feedLines: FeedLines;
	readonly #sentences: FeedSentences;

	constructor(project: string) {
		this.#feedLines = FeedLines.withSessionNumbers(project);
		this.#sentences = new FeedSentences(project);
	}

	// The entry that follows it in the feed, the next older one, holds a
	// finish's closing note, recorded with the finish a moment before it.
	write(
		entry: ActivityEntry,
		nextOlder: ActivityEntry | undefined,
	): EntryLines {
		const { who, sentence } = this.#feedLines.write(entry);
		return {
			who: whoLineOf(entry, capitalized(plainTextOf(who))),
			lines:
				entry.what === "message-sent"
					? this.#messageLines(entry)
					: linesOf(entry, plainTextOf(sentence), nextOlder),
		};
	}

	// The text is whole, with its line breaks, and not cut as a line is. The
	// white space at its edges is left out: a quote does not end in any.
	#messageLines(entry: MessageEntry & ActivityEntry): FormattedText {
		const line = lineOf(entry, plainTextOf(this.#sentences.toldYou(entry)));
		return joined([line, styled("blockquote", entry.text.trim())], "\n");
	}
}

function linesOf(
	entry: ActivityEntry,
	said: string,
	nextOlder: ActivityEntry | undefined,
): FormattedText {
	const line = lineOf(entry, said);
	const firstWords = findSaidWith(entry, nextOlder);
	return firstWords === undefined
		? line
		: joined([line, quoteOf(firstWords)], "\n");
}

function lineOf(entry: ActivityEntry, said: string): FormattedText {
	const sentence = cutTo(said, LONGEST_LINE);
	const mark = MARKS[entry.what];
	const text = mark === undefined ? sentence : `${mark} ${sentence}`;
	const id = "item" in entry ? entry.item : undefined;
	const offset = id === undefined ? -1 : text.indexOf(id);
	return id === undefined || offset < 0
		? plain(text)
		: withStyleOver(plain(text), { type: "code", offset, length: id.length });
}

function quoteOf(firstWords: string): FormattedText {
	return styled("expandable_blockquote", cutTo(firstWords, LONGEST_LINE));
}

// The feed's entries have the name of their session beside its number, when
// the session has one.
type NamedSession = {
	readonly session?: number;
	readonly sessionName?: string;
};

// Such as "Session 56 · telegram formatting", where the session has a name.
function whoLineOf(entry: ActivityEntry, who: string): string {
	const { session, sessionName } = entry as ActivityEntry & NamedSession;
	return session === undefined || sessionName === undefined || who === ""
		? who
		: `Session ${session} · ${sessionName}`;
}

function capitalized(text: string): string {
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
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
