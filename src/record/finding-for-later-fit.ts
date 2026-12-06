import { FindingDoesNotFitError } from "./finding-does-not-fit-error.ts";
import type { NewFinding } from "./findings.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { WorkItem, WorkItemStatus } from "./work-items.ts";

// What fits the work item a finding for later concerns: one of the finding's
// project that is open or started, and not the work item the finding is on.
// The project's work items are given with the archived ones.
export function requireForLaterFits(
	{ item, forLater }: NewFinding,
	projectWorkItems: readonly WorkItem[],
): void {
	if (forLater === undefined) {
		return;
	}
	const concerned = projectWorkItems.find(({ id }) => id === forLater);
	if (concerned === undefined) {
		throw new FindingDoesNotFitError(
			"forLater",
			`there is no work item ${forLater} in the project ${projectKeyOf(item)}`,
		);
	}
	if (forLater === item) {
		throw new FindingDoesNotFitError(
			"forLater",
			`${item} is the work item this finding is on, so name the work item the remark is about`,
		);
	}
	const problem = problemOfStatus(concerned.status, forLater);
	if (problem !== undefined) {
		throw new FindingDoesNotFitError("forLater", problem);
	}
}

// Undefined for a work item that is open or started. A new status fails to
// compile here until it is named.
function problemOfStatus(
	status: WorkItemStatus,
	item: string,
): string | undefined {
	switch (status) {
		case "open":
		case "started":
			return undefined;
		case "done":
			return `${item} is done, so name a work item that is open or started, or file a defect for what is wrong in ${item}`;
		case "archived":
			return `${item} is archived, so name a work item that is open or started`;
	}
}
