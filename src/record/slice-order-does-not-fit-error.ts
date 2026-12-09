import { misfitsLine } from "./misfits-line.ts";

// The numbers of an order that do not fit, each sort in rising order, each
// number once.
export type SliceOrderMisfits = {
	readonly leftOut: readonly number[];
	readonly namedTwice: readonly number[];
	readonly notASlice: readonly number[];
};

export class SliceOrderDoesNotFitError extends Error {
	constructor(misfits: SliceOrderMisfits) {
		super(
			misfitsLine(
				"The order must name every slice of the project that is not archived, once.",
				[
					["Left out", misfits.leftOut],
					["Named twice", misfits.namedTwice],
					["Not a slice", misfits.notASlice],
				],
			),
		);
	}
}
