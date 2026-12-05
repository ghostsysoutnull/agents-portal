import { countByStatus, type StatusCounts } from "./count-by-status.ts";
import type { SliceNamed, Slices } from "./slices.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

export type SliceState = "open" | "under-way" | "to-be-checked";

// How far a slice is, read from the work items it has now.
export type SliceStanding = {
	readonly state: SliceState;
	readonly counts: StatusCounts;
	// In the order of their numbers.
	readonly workItems: readonly WorkItem[];
};

// Works out how far a slice is from the work items placed in it.
export class SliceStandings {
	readonly #slices: Pick<Slices, "get">;
	readonly #workItems: Pick<WorkItems, "getAll">;

	constructor(
		slices: Pick<Slices, "get">,
		workItems: Pick<WorkItems, "getAll">,
	) {
		this.#slices = slices;
		this.#workItems = workItems;
	}

	getOf(named: SliceNamed): SliceStanding {
		this.#slices.get(named);
		const workItems = this.#workItems
			.getAll(named.project)
			.filter((workItem) => workItem.slice === named.slice);
		const counts = countByStatus(workItems);
		return { state: stateOf(counts), counts, workItems };
	}
}

// A slice with no work items is open.
function stateOf({ open, started, done }: StatusCounts): SliceState {
	if (started === 0 && done === 0) {
		return "open";
	}
	if (open === 0 && started === 0) {
		return "to-be-checked";
	}
	return "under-way";
}
