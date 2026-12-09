import { countByStatus, type StatusCounts } from "./count-by-status.ts";
import type { GroupField } from "./groupings.ts";
import type { Group, GroupNamedBy } from "./groups.ts";
import type { WorkItem, WorkItems } from "./work-items.ts";

// Where the standings read the slices or the epics of a project.
type GroupSource<Field extends GroupField> = {
	isArchived(named: GroupNamedBy<Field>): boolean;
	getAll(project: string): readonly Group[];
};

// How far a slice or an epic is, read from the work items it has now, unless
// it is archived. Its state when every one of them is done is the one word the
// two differ in.
export type Standing<AllDoneState extends string> = {
	readonly state: "open" | "under-way" | AllDoneState | "archived";
	readonly counts: StatusCounts;
	// In the order of their numbers.
	readonly workItems: readonly WorkItem[];
};

// A slice or an epic with how far it is.
export type StandingOf<AllDoneState extends string> = {
	readonly group: Group;
	readonly standing: Standing<AllDoneState>;
};

// What tells one grouping's standings from the other's.
type StandingRule<Field extends GroupField, AllDoneState extends string> = {
	readonly field: Field;
	readonly allDoneState: AllDoneState;
};

// Works out how far a slice or an epic is from the work items placed in it.
export class Standings<Field extends GroupField, AllDoneState extends string> {
	readonly #groups: GroupSource<Field>;
	readonly #workItems: Pick<WorkItems, "getAll">;
	readonly #rule: StandingRule<Field, AllDoneState>;

	constructor(
		groups: GroupSource<Field>,
		workItems: Pick<WorkItems, "getAll">,
		rule: StandingRule<Field, AllDoneState>,
	) {
		this.#groups = groups;
		this.#workItems = workItems;
		this.#rule = rule;
	}

	// Refuses a slice or an epic the project does not have.
	getOf(named: GroupNamedBy<Field>): Standing<AllDoneState> {
		const isArchived = this.#groups.isArchived(named);
		const workItems = this.#workItems.getAll(named.project);
		const standing = this.#standingOf(
			this.#placedIn(workItems, named[this.#rule.field]),
		);
		return isArchived ? { ...standing, state: "archived" } : standing;
	}

	// In the order the groups are in, from one reading of the work items. The
	// archived are left out.
	getAll(project: string): readonly StandingOf<AllDoneState>[] {
		const groups = this.#groups.getAll(project);
		const workItems = this.#workItems.getAll(project);
		return groups.map((group) => ({
			group,
			standing: this.#standingOf(this.#placedIn(workItems, group.number)),
		}));
	}

	#placedIn(workItems: readonly WorkItem[], number: number): WorkItem[] {
		const { field } = this.#rule;
		return workItems.filter((workItem) => workItem[field] === number);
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
