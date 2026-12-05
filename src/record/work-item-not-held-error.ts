export class WorkItemNotHeldError extends Error {
	constructor(item: string, session: number) {
		super(
			`Session ${session} does not hold work item ${item}: claim the work item first.`,
		);
	}
}
