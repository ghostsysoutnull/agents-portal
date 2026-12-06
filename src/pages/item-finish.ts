import type { HistoryEvent, ItemAnswer } from "./item-answer.ts";

// The finish of a work item that is done: the last item-finished event of its
// history.
export function findFinish({
	item,
	history,
}: Pick<ItemAnswer, "item" | "history">): HistoryEvent | undefined {
	return item.status === "done"
		? history.findLast((event) => event.kind === "item-finished")
		: undefined;
}
