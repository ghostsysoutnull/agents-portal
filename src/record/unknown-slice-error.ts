import { UnknownTitledThingError } from "./unknown-titled-thing-error.ts";

export class UnknownSliceError extends UnknownTitledThingError {
	constructor(project: string, slice: number | string) {
		super(project, "slice", slice);
	}
}
