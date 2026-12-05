export class WorkItemHeldError extends Error {
	constructor(item: string, heldBy: number) {
		super(
			`Work item ${item} is held by session ${heldBy}: claim another work item, or ask that session to finish or hand off.`,
		);
	}
}
