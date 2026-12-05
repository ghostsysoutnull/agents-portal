import { CauseNotStatedError } from "./cause-not-stated-error.ts";
import type { Actor, NewEvent } from "./event.ts";
import { InvalidCauseError } from "./invalid-cause-error.ts";
import { NotADefectError } from "./not-a-defect-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

export const CAUSE_UNKNOWN = "unknown";

export type Finishing = {
	readonly item: string;
	readonly session: number;
	// The id of the work item that caused a defect, or CAUSE_UNKNOWN.
	readonly cause?: string;
};

// The rules on a defect's cause, for every way a work item is finished.
export class FinishRules {
	readonly #workItems: WorkItems;

	constructor(workItems: WorkItems) {
		this.#workItems = workItems;
	}

	requireCauseFit(workItem: WorkItem, cause: string | undefined): void {
		if (workItem.kind !== "defect") {
			requireNoCause(workItem.id, cause);
		} else if (cause === undefined) {
			throw new CauseNotStatedError(workItem.id);
		} else if (cause !== CAUSE_UNKNOWN) {
			this.#requireCauseInSameProject(workItem.id, cause);
		}
	}

	#requireCauseInSameProject(item: string, cause: string): void {
		const isOwnProject = projectKeyOf(cause) === projectKeyOf(item);
		if (cause === item || !isOwnProject) {
			throw new InvalidCauseError(item, cause);
		}
		this.#workItems.get(cause);
	}
}

function requireNoCause(item: string, cause: string | undefined): void {
	if (cause !== undefined) {
		throw new NotADefectError(item);
	}
}

export function finishingEvents({
	item,
	session,
	cause,
}: Finishing): NewEvent[] {
	const actor: Actor = { kind: "session", session };
	const project = projectKeyOf(item);
	const events: NewEvent[] = [];
	if (cause !== undefined && cause !== CAUSE_UNKNOWN) {
		events.push({
			project,
			actor,
			kind: "cause-recorded",
			details: { item, cause },
		});
	}
	events.push({ project, actor, kind: "item-finished", details: { item } });
	return events;
}
