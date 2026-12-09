import type { Epics } from "./epics.ts";
import { Standings } from "./standings.ts";
import type { WorkItems } from "./work-items.ts";

// Works out how far an epic is: all done when all its work items are done.
export class EpicStandings extends Standings<"epic", "all-done"> {
	constructor(
		epics: Pick<Epics, "isArchived" | "getAll">,
		workItems: Pick<WorkItems, "getAll">,
	) {
		super(epics, workItems, { field: "epic", allDoneState: "all-done" });
	}
}
