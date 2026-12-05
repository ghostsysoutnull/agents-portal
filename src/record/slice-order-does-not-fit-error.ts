// The numbers of an order that do not fit, each sort in rising order, each
// number once.
export type SliceOrderMisfits = {
	readonly leftOut: readonly number[];
	readonly namedTwice: readonly number[];
	readonly notASlice: readonly number[];
};

export class SliceOrderDoesNotFitError extends Error {
	constructor(misfits: SliceOrderMisfits) {
		const parts = [
			listed("Left out", misfits.leftOut),
			listed("Named twice", misfits.namedTwice),
			listed("Not a slice", misfits.notASlice),
		];
		super(
			["The order must name every slice of the project once.", ...parts]
				.filter((part) => part !== "")
				.join(" "),
		);
	}
}

// A sort with no number is left out of the line.
function listed(sort: string, numbers: readonly number[]): string {
	return numbers.length === 0 ? "" : `${sort}: ${numbers.join(", ")}.`;
}
