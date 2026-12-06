import { groupBy } from "./group-by.ts";
import type { Run, UsageEntry } from "./runs.ts";

// The usage of the runs of one answer by the work item it was made on, found
// once for all the work items, in the order the runs and their requests come.
export class UsageOnItems {
	readonly #ofAllRuns: ReadonlyMap<string, readonly UsageEntry[]>;
	readonly #ofMainRuns: ReadonlyMap<string, readonly UsageEntry[]>;

	constructor(runs: readonly Run[]) {
		this.#ofAllRuns = usageByItem(runs.flatMap((run) => run.usage));
		this.#ofMainRuns = usageByItem(
			runs
				.filter((run) => run.subAgentId === undefined)
				.flatMap((run) => run.usage),
		);
	}

	of(item: string): readonly UsageEntry[] {
		return this.#ofAllRuns.get(item) ?? [];
	}

	// Only the main runs' usage chooses a model and effort.
	ofMainRuns(item: string): readonly UsageEntry[] {
		return this.#ofMainRuns.get(item) ?? [];
	}
}

// The usage made on a work item, by the work item; the rest is left out.
export function usageByItem(
	usage: readonly UsageEntry[],
): Map<string, UsageEntry[]> {
	return groupBy(
		usage.filter((entry) => entry.item !== undefined),
		(entry) => entry.item ?? "",
	);
}
