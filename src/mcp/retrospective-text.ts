import type {
	RetrospectiveAnswer,
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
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
