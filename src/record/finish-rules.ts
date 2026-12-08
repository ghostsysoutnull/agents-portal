import { CauseNotStatedError } from "./cause-not-stated-error.ts";
import type { Actor, NewEvent } from "./event.ts";
import { InvalidCauseError } from "./invalid-cause-error.ts";
import { NotADefectError } from "./not-a-defect-error.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { CauseRecording, WorkItem, WorkItems } from "./work-items.ts";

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
		if (!isAnotherOfSameProject(item, cause)) {
			throw new InvalidCauseError(item, cause);
		}
		this.#workItems.get(cause);
	}
}

// A defect's cause is another work item of the defect's own project.
export function isAnotherOfSameProject(item: string, cause: string): boolean {
	return cause !== item && projectKeyOf(cause) === projectKeyOf(item);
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
	const events: NewEvent[] = [];
	if (cause !== undefined && cause !== CAUSE_UNKNOWN) {
		events.push(causeEvent({ item, cause }, actor));
	}
	events.push({
		project: projectKeyOf(item),
		actor,
		kind: "item-finished",
		details: { item },
	});
	return events;
}

export function causeEvent(
	{ item, cause }: CauseRecording,
	actor: Actor,
): NewEvent {
	return {
		project: projectKeyOf(item),
		actor,
		kind: "cause-recorded",
		details: { item, cause },
	};
}
