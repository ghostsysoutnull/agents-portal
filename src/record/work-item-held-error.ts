import { writeSession } from "../session-text.ts";

// The holder is written with its name when one is given.
export class WorkItemHeldError extends Error {
	constructor(item: string, heldBy: number, heldByName?: string) {
		super(
			`Work item ${item} is held by ${writeSession(heldBy, heldByName)}: claim another work item, or ask that session to finish or hand off.`,
		);
	}
}
