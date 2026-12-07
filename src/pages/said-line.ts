import type {
	FeedEntry,
	FindingEntry,
	HandoffEntry,
	NoteEntry,
	SuggestionStateSetEntry,
} from "./activity-answer.ts";
import { excerptOf } from "./excerpt.ts";
import { type Html, html } from "./html.ts";

// What an entry said, with who it was said by, when that is told.
type Said = { readonly text: string; readonly lead?: string };

// The line under a sentence of the feed with the first words of a note, a
// finding, a handoff or a suggestion, such as "found by reviewer: A held claim
// is not refused." Nothing for any other entry, for one that lacks a key it
// needs, and for a text with no excerpt.
export function saidLineOf(entry: FeedEntry): Html {
	const said = saidOf(entry);
	const excerpt = said === undefined ? undefined : excerptOf(said.text);
	if (said === undefined || excerpt === undefined) {
		return html``;
	}
	const lead =
		said.lead === undefined
			? ""
			: html`<span class="muted">${said.lead}</span> `;
	return html`<div class="said">${lead}${excerpt}</div>`;
}

function saidOf(entry: FeedEntry): Said | undefined {
	switch (entry.what) {
		case "note-added":
			return noteSaid(entry);
		case "session-handed-off":
			return handoffSaid(entry);
		case "finding-recorded":
			return recordedFindingSaid(entry);
		case "finding-rejected":
		case "finding-withdrawn":
			return findingSaid(entry);
		case "suggestion-made":
			return { text: entry.text };
		case "suggestion-state-set":
			return judgementSaid(entry);
		default:
			return undefined;
	}
}

function noteSaid({ text }: NoteEntry): Said | undefined {
	return text === undefined ? undefined : { text };
}

function handoffSaid({ done }: HandoffEntry): Said | undefined {
	return done === undefined ? undefined : { text: done };
}

// Such as "found by reviewer, counts against main:" or "found by reviewer, for
// AP-33:".
function recordedFindingSaid({
	text,
	foundBy,
	countsAgainst,
	forLater,
}: FindingEntry): Said | undefined {
	if (text === undefined || foundBy === undefined) {
		return undefined;
	}
	if (countsAgainst !== undefined) {
		return {
			text,
			lead: `found by ${foundBy}, counts against ${countsAgainst}:`,
		};
	}
	return forLater === undefined
		? undefined
		: { text, lead: `found by ${foundBy}, for ${forLater}:` };
}

// Such as "found by reviewer:".
function findingSaid({ text, foundBy }: FindingEntry): Said | undefined {
	if (text === undefined || foundBy === undefined) {
		return undefined;
	}
	return { text, lead: `found by ${foundBy}:` };
}

// Why it helped or was withdrawn; a suggestion put into effect says nothing.
function judgementSaid(entry: SuggestionStateSetEntry): Said | undefined {
	return "why" in entry ? { text: entry.why, lead: "why:" } : undefined;
}
