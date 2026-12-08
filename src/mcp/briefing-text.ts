import { writeSession } from "../session-text.ts";
import type { BriefingAnswer, LeadAnswer } from "./answers.ts";
import { writeRetrospectiveInBriefing } from "./retrospective-text.ts";
import { writeSuggestionsWatched } from "./suggestion-text.ts";
import { writeItemLine, writeListUnder, writeSection } from "./text.ts";

// The briefing as the agent reads it, its sections in the order of the
// session exchange.
export function writeBriefing({ session, briefing }: LeadAnswer): string {
	return [
		`Session ${session}.`,
		...writeLastHandoff(briefing.lastHandoff),
		...writeRetrospectiveInBriefing(briefing.retrospective),
		...writeSuggestionsWatched(briefing.suggestionsWatched),
		...writeSection("Dead sessions", briefing.deadSessions.map(writeDead)),
		...writeSection(
			"Claims",
			briefing.claims.map(
				(claim) =>
					`${writeItemLine(claim)}, held by ${writeSession(claim.heldBy, claim.heldByName)}`,
			),
		),
		...writeSection("Started items", briefing.startedItems.map(writeItemLine)),
		...writeSection("Open items", writeOpenItems(briefing)),
	].join("\n");
}

function writeLastHandoff(
	handoff: BriefingAnswer["lastHandoff"] | undefined,
): string[] {
	if (handoff === undefined) {
		return ["Last handoff: none"];
	}
	return [
		`Last handoff: ${writeSession(handoff.session, handoff.sessionName)}, at ${handoff.at}`,
		writeListUnder("Done", handoff.done),
		writeListUnder("Left", handoff.left),
		writeListUnder("Learned", handoff.learned),
	];
}

function writeDead({
	session,
	name,
	lastSignOfLife,
	item,
}: BriefingAnswer["deadSessions"][number]): string {
	const held = item === undefined ? "" : `, held ${writeItemLine(item)}`;
	return `${writeSession(session, name)}, silent since ${lastSignOfLife}${held}`;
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
