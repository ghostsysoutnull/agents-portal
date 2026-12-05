export class UnknownSliceError extends Error {
	constructor(project: string, slice: number | string) {
		super(
			`Project ${project} has no slice ${slice}: list the project's slices for their numbers.`,
		);
	}
}
