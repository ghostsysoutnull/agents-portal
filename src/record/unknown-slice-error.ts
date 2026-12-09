import { UnknownGroupError } from "./unknown-group-error.ts";

export class UnknownSliceError extends UnknownGroupError {
	constructor(project: string, slice: number | string) {
		super(project, "slice", slice);
	}
}
