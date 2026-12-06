import type {
	BriefingRetrospectiveAnswer,
	RetrospectiveAnswer,
	RetrospectiveDueAnswer,
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
	RetrospectiveUnderWayAnswer,
} from "./answers.ts";
import { writeSection } from "./text.ts";
import { writeHeldStatus } from "./work-item-text.ts";

const BEGUN_LINES: Record<
	RetrospectiveStartAnswer["begun"],
	(retrospective: RetrospectiveAnswer) => string
> = {
	new: ({ number, item }) =>
		`Retrospective ${number} started, as work item ${item}.`,
	"taken-over": ({ number, item }) =>
		`Retrospective ${number} taken over, as work item ${item}.`,
	"already-held": ({ number, item }) =>
		`This session holds retrospective ${number} already, as work item ${item}.`,
};

// How the session came to hold its retrospective, then the reading.
export function writeStart(start: RetrospectiveStartAnswer): string {
	const begunLine = BEGUN_LINES[start.begun](start.retrospective);
	return [begunLine, writeRetrospectives(start)].join("\n");
}

export function writeRetrospectives({
	retrospectives,
}: RetrospectivesAnswer): string {
	return writeSection(
		"Retrospectives",
		retrospectives.map(writeRetrospective),
	).join("\n");
}

// Such as: Retrospective 1, AP-130, by session 24: done.
function writeRetrospective({
	number,
	item,
	session,
	status,
	heldBy,
}: RetrospectiveAnswer): string {
	return `Retrospective ${number}, ${item}, by session ${session}: ${writeHeldStatus(status, heldBy)}.`;
}

// The line after the line of finish.
export function writeDueAfterFinish(
	due: RetrospectiveDueAnswer | undefined,
): readonly string[] {
	if (due === undefined) {
		return [];
	}
	return [
		`A retrospective is due: ${writeDueSigns(due)}. Run /retrospective before your next work item.`,
	];
}

// The briefing's line right after the last handoff.
export function writeRetrospectiveInBriefing(
	retrospective: BriefingRetrospectiveAnswer | undefined,
): readonly string[] {
	if (retrospective === undefined) {
		return [];
	}
	const standing =
		"due" in retrospective
			? `due. ${writeDueSigns(retrospective.due)}.`
			: writeUnderWay(retrospective.underWay);
	return [`Retrospective: ${standing}`];
}

function writeUnderWay({
	number,
	heldBy,
}: RetrospectiveUnderWayAnswer): string {
	return heldBy === undefined
		? `retrospective ${number} is under way and not held. Run /retrospective to go on with it.`
		: `retrospective ${number} is under way, held by session ${heldBy}.`;
}

// Such as: 12 work items were finished and 1 defect got its cause since
// retrospective 3. Only the signs that hold are named.
function writeDueSigns({
	finished,
	causes,
	since,
}: RetrospectiveDueAnswer): string {
	const signs = [
		...(finished === undefined ? [] : [`${finished} work items were finished`]),
		...(causes === undefined ? [] : [writeCauses(causes)]),
	];
	const mark =
		since === undefined ? "the project began" : `retrospective ${since}`;
	return `${signs.join(" and ")} since ${mark}`;
}

function writeCauses(causes: number): string {
	return causes === 1
		? "1 defect got its cause"
		: `${causes} defects got their cause`;
}
