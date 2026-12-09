import { listText } from "../list-text.ts";
import { type GroupInLine, groupTextFirst } from "./group-in-line.ts";

// A slice or an epic archived while it holds work items that are open or
// started.
export class GroupHoldsWorkNotDoneError extends Error {
	constructor(group: GroupInLine, items: readonly string[]) {
		const holds = `${groupTextFirst(group)} holds ${listText(items)}`;
		super(
			items.length === 1
				? `${holds}, which is not done: take it out or archive it first.`
				: `${holds}, which are not done: take them out or archive them first.`,
		);
	}
}
