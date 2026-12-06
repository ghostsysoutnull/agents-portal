import { countByStatus, type StatusCounts } from "./count-by-status.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

// The field of a work item that groups it: its slice or its epic.
type GroupField = "slice" | "epic";

// A slice or an epic as a caller names it: by its project and its number.
type GroupNamed<Field extends GroupField> = { readonly project: string } & {
	readonly [field in Field]: number;
};

// How far a slice or an epic is, read from the work items it has now. Its
// state when every one of them is done is the one word the two differ in.
export type Standing<AllDoneState extends string> = {
	readonly state: "open" | "under-way" | AllDoneState;
	readonly counts: StatusCounts;
	// In the order of their numbers.
	readonly workItems: readonly WorkItem[];
};

// What tells one grouping's standings from the other's.
type StandingRule<Field extends GroupField, AllDoneState extends string> = {
	readonly field: Field;
	readonly allDoneState: AllDoneState;
};

// Works out how far a slice or an epic is from the work items placed in it.
export class Standings<Field extends GroupField, AllDoneState extends string> {
	readonly #groups: { get(named: GroupNamed<Field>): unknown };
	readonly #workItems: Pick<WorkItems, "getAll">;
	readonly #rule: StandingRule<Field, AllDoneState>;

	constructor(
		groups: { get(named: GroupNamed<Field>): unknown },
		workItems: Pick<WorkItems, "getAll">,
		rule: StandingRule<Field, AllDoneState>,
	) {
		this.#groups = groups;
		this.#workItems = workItems;
		this.#rule = rule;
	}

	// Refuses a slice or an epic the project does not have.
	getOf(named: GroupNamed<Field>): Standing<AllDoneState> {
		this.#groups.get(named);
		const { field } = this.#rule;
		const workItems = this.#workItems
			.getAll(named.project)
			.filter((workItem) => workItem[field] === named[field]);
		return this.#standingOf(workItems);
	}

	// A group with no work items is open.
	#standingOf(workItems: readonly WorkItem[]): Standing<AllDoneState> {
		const counts = countByStatus(workItems);
		const { open, started, done } = counts;
		if (started === 0 && done === 0) {
			return { state: "open", counts, workItems };
		}
		if (open === 0 && started === 0) {
			return { state: this.#rule.allDoneState, counts, workItems };
		}
		return { state: "under-way", counts, workItems };
	}
}
