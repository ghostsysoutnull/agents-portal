import { CauseNotAnotherWorkItemError } from "./cause-not-another-work-item-error.ts";
import { CauseOfNotADefectError } from "./cause-of-not-a-defect-error.ts";
import { DefectNotDoneError } from "./defect-not-done-error.ts";
import { CAUSE_UNKNOWN, isAnotherOfSameProject } from "./finish-rules.ts";
import { UnknownIsNoCauseError } from "./unknown-is-no-cause-error.ts";
import { WorkItemArchivedError } from "./work-item-archived-error.ts";
import type { WorkItem } from "./work-items.ts";

// The rules on a cause recorded or corrected after the finish, in the order
// they are checked. That the cause exists is checked last, by the caller.
export function requireLaterCauseFit(defect: WorkItem, cause: string): void {
	if (defect.kind !== "defect") {
		throw new CauseOfNotADefectError(defect.id);
	}
	requireDone(defect);
	if (cause === CAUSE_UNKNOWN) {
		throw new UnknownIsNoCauseError(defect.id);
	}
	if (!isAnotherOfSameProject(defect.id, cause)) {
		throw new CauseNotAnotherWorkItemError(defect.id, cause);
	}
}

// A defect that is not done states its cause at its finish.
function requireDone({ id, status }: WorkItem): void {
	if (status === "archived") {
		throw new WorkItemArchivedError(id);
	}
	if (status !== "done") {
		throw new DefectNotDoneError(id);
	}
}
