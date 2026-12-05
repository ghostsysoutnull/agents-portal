export class WorkItemNeverClaimedError extends Error {
	constructor(item: string, session: number) {
		super(
			`Session ${session} never claimed work item ${item}: claim the work item and hand off again.`,
		);
	}
}
