import type {
	HandoffMatchAnswer,
	SearchAnswer,
	WorkItemMatchAnswer,
} from "./answers.ts";
import { writeSection } from "./text.ts";

// The section "Matches": one line for each match, then how many are not
// shown, if any.
export function writeMatches({ matches, notShown }: SearchAnswer): string {
	const notShownLines =
		notShown > 0 ? [`and ${notShown} more: narrow the search`] : [];
	return writeSection("Matches", [
		...matches.map(writeMatch),
		...notShownLines,
	]).join("\n");
}

function writeMatch(match: WorkItemMatchAnswer | HandoffMatchAnswer): string {
	return "item" in match ? writeWorkItemMatch(match) : writeHandoffMatch(match);
}

// Names no holder: only the first line of a detail does. A match in the title
// ends after the title.
function writeWorkItemMatch(match: WorkItemMatchAnswer): string {
	const { item, kind, status, title, where, line } = match;
	const workItem = `${item} ${kind}, ${status}: ${title}`;
	return where === "title" ? workItem : `${workItem} | ${where}: ${line}`;
}

function writeHandoffMatch({
	session,
	at,
	where,
	line,
}: HandoffMatchAnswer): string {
	return `handoff of session ${session}, at ${at} | ${where}: ${line}`;
}
