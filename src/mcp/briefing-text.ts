import type { BriefingAnswer, HandoffAnswer, LeadAnswer } from "./answers.ts";
import type { RetrospectiveLines } from "./retrospective-lines.ts";
import { writeSuggestionsWatched } from "./suggestion-text.ts";
import { writeItemLine, writeListUnder, writeSection } from "./text.ts";

// The briefing as the agent reads it, its sections in the order of the
// session exchange.
export function writeBriefing(
	{ session, briefing }: LeadAnswer,
	retrospectiveLines: RetrospectiveLines,
): string {
	return [
		`Session ${session}.`,
		...writeLastHandoff(briefing.lastHandoff),
		...retrospectiveLines.writeInBriefing(briefing.retrospective),
		...writeSuggestionsWatched(briefing.suggestionsWatched),
		...writeSection("Dead sessions", briefing.deadSessions.map(writeDead)),
		...writeSection(
			"Claims",
			briefing.claims.map(
				(claim) => `${writeItemLine(claim)}, held by session ${claim.heldBy}`,
			),
		),
		...writeSection("Started items", briefing.startedItems.map(writeItemLine)),
		...writeSection("Open items", writeOpenItems(briefing)),
	].join("\n");
}

function writeLastHandoff(handoff: HandoffAnswer | undefined): string[] {
	if (handoff === undefined) {
		return ["Last handoff: none"];
	}
	return [
		`Last handoff: session ${handoff.session}, at ${handoff.at}`,
		writeListUnder("Done", handoff.done),
		writeListUnder("Left", handoff.left),
		writeListUnder("Learned", handoff.learned),
	];
}

function writeDead({
	session,
	lastSignOfLife,
	item,
}: BriefingAnswer["deadSessions"][number]): string {
	const held = item === undefined ? "" : `, held ${writeItemLine(item)}`;
	return `session ${session}, silent since ${lastSignOfLife}${held}`;
}

function writeOpenItems({
	openItems,
	openItemsNotShown,
}: BriefingAnswer): string[] {
	const lines = openItems.map(writeItemLine);
	return openItemsNotShown === 0
		? lines
		: [...lines, `and ${openItemsNotShown} more`];
}
