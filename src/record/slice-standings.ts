import type { Slices } from "./slices.ts";
import { Standings } from "./standings.ts";
import type { WorkItems } from "./work-items.ts";

// Works out how far a slice is: to be checked when all its work items are done.
export class SliceStandings extends Standings<"slice", "to-be-checked"> {
	constructor(
		slices: Pick<Slices, "isArchived" | "getAll">,
		workItems: Pick<WorkItems, "getAll">,
	) {
		super(slices, workItems, {
			field: "slice",
			allDoneState: "to-be-checked",
		});
	}
}
