import type {
	BriefingRetrospectiveAnswer,
	FaultKindAnswer,
	KindMadeAnswer,
	KindsAnswer,
	RetrospectiveAnswer,
	RetrospectiveDueAnswer,
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
	RetrospectiveUnderWayAnswer,
	SortAnswer,
	UnsortedAnswer,
	UnsortedFindingAnswer,
} from "./answers.ts";
import { writeOutcomeAndSides, writeSection } from "./text.ts";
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

// The retrospectives, the kinds of fault and the findings under no kind.
export function writeRetrospectives(reading: RetrospectivesAnswer): string {
	return [
		...writeSection(
			"Retrospectives",
			reading.retrospectives.map(writeRetrospective),
		),
		...writeKindLines(reading),
		...writeUnsortedLines(reading),
	].join("\n");
}

// Such as: Kind 4 made: a rule with a gap. Then the kinds of fault.
export function writeKindMade({ kind, kinds }: KindMadeAnswer): string {
	const madeLine = `Kind ${kind.number} made: ${withFullStop(kind.name)}`;
	return [madeLine, ...writeKindLines({ kinds })].join("\n");
}

// Such as: 3 findings sorted. 2 were under that kind already. Then the kinds
// of fault and the next findings to sort.
export function writeSorting(sorting: SortAnswer): string {
	return [
		writeSortedLine(sorting),
		...writeKindLines(sorting),
		...writeUnsortedLines(sorting),
	].join("\n");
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

function writeSortedLine({ sorted, unchanged }: SortAnswer): string {
	const sortedLine = `${writeCount(sorted, "finding", "findings")} sorted.`;
	if (unchanged === 0) {
		return sortedLine;
	}
	const verb = unchanged === 1 ? "was" : "were";
	return `${sortedLine} ${unchanged} ${verb} under that kind already.`;
}

function writeKindLines({ kinds }: KindsAnswer): string[] {
	return writeSection("Kinds of fault", kinds.map(writeKind));
}

// Such as: Kind 1, a rule with a gap (12 faults caught, 1 finding rejected): a
// rule that leaves a case unsaid
function writeKind({
	number,
	name,
	belongs,
	faultsCaught,
	findingsRejected,
}: FaultKindAnswer): string {
	const faults = writeCount(faultsCaught, "fault caught", "faults caught");
	const rejected = writeCount(
		findingsRejected,
		"finding rejected",
		"findings rejected",
	);
	return `Kind ${number}, ${name} (${faults}, ${rejected}): ${belongs}`;
}

function writeUnsortedLines({ unsorted }: UnsortedAnswer): string[] {
	const { findings, rest } = unsorted;
	return writeSection(
		writeUnsortedHeading(findings.length, rest),
		findings.map(writeUnsortedFinding),
	);
}

// Such as: Findings under no kind, 730 in all, the oldest 200 here. The count
// in all is the listed ones and the rest together.
function writeUnsortedHeading(listed: number, rest: number): string {
	const heading = "Findings under no kind";
	if (listed === 0) {
		return heading;
	}
	const inAll = `${heading}, ${listed + rest} in all`;
	return rest === 0 ? inAll : `${inAll}, the oldest ${listed} here`;
}

// Such as: AP-40 finding 3, fault, found by reviewer, counts against main: The
// refusal's status is not named.
function writeUnsortedFinding(finding: UnsortedFindingAnswer): string {
	const { item, number, text } = finding;
	return `${item} finding ${number}, ${writeOutcomeAndSides(finding)}: ${text}`;
}

function writeCount(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

function withFullStop(text: string): string {
	return text.endsWith(".") ? text : `${text}.`;
}
