export class FindingWithdrawnError extends Error {
	constructor(item: string, number: number) {
		super(
			`Finding ${number} of work item ${item} is withdrawn: it is taken as never recorded, so record a new finding if one is needed.`,
		);
	}
}
