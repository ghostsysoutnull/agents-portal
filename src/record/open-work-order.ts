import type { RecordedEvent } from "./event.ts";
import { OpenWorkOrderDoesNotFitError } from "./open-work-order-does-not-fit-error.ts";

// The ids of every work item of the events, in the order of the open work.
// Until an order is set they are in the order created, and a work item created
// or brought back after one was set goes last. A work item that left the open
// work keeps a place here, which the open work does not show.
export function workItemOrderIn(
	events: readonly RecordedEvent[],
): readonly string[] {
	let order: string[] = [];
	for (const event of events) {
		if (event.kind === "item-created") {
			order.push(event.details.item);
		} else if (event.kind === "item-restored") {
			order = putLast(event.details.item, order);
		} else if (event.kind === "order-set") {
			order = putFirst(event.details.items, order);
		}
	}
	return order;
}

function putLast(last: string, order: readonly string[]): string[] {
	return [...order.filter((id) => id !== last), last];
}

function putFirst(
	first: readonly string[],
	order: readonly string[],
): string[] {
	return [...first, ...order.filter((id) => !first.includes(id))];
}

// The ids of a project's work items: every one, and the open ones.
export type WorkItemIds = {
	readonly all: ReadonlySet<string>;
	readonly open: ReadonlySet<string>;
};

// Refuses an order that names anything but the open work items of the
// project, each once.
export function requireOpenWorkItemsOnce(
	{ all, open }: WorkItemIds,
	named: readonly string[],
): void {
	const isNamedTwice = (id: string) =>
		named.indexOf(id) !== named.lastIndexOf(id);
	const misfits = {
		namedTwice: once(named.filter((id) => open.has(id) && isNamedTwice(id))),
		notOpen: once(named.filter((id) => all.has(id) && !open.has(id))),
		notAWorkItem: once(named.filter((id) => !all.has(id))),
	};
	if (Object.values(misfits).some((ids) => ids.length > 0)) {
		throw new OpenWorkOrderDoesNotFitError(misfits);
	}
}

// In the order first named.
function once(ids: readonly string[]): string[] {
	return [...new Set(ids)];
}

// Whether the work items named are already the first of the open work, in the
// order given. The empty list always is.
export function isFirstOf(
	open: readonly string[],
	named: readonly string[],
): boolean {
	return named.every((id, place) => open[place] === id);
}
