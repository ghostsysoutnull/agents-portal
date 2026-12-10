import {
	countFaultsFoundBy,
	countFindings,
	type FindingCounts,
} from "./fault-kinds-reading.ts";
import { type FindingOfItem, findingsOfAllIn } from "./findings.ts";
import { groupBy } from "./group-by.ts";
import { UsageOnItems } from "./usage-on-items.ts";
import { spendOf } from "./usage-totals.ts";
import type { WorkReading } from "./work-reading.ts";
import { WorkTimes } from "./work-times.ts";

// Both absent when no run has usage on the work item.
export type MoneyAndTime = {
	readonly costUsd?: number;
	readonly workingMs?: number;
};

// The money, the working time and the findings of each of a project's work
// items, from one reading of its work, sorted out once for all of them.
export class WorkItemFigures {
	readonly #usage: UsageOnItems;
	readonly #times: WorkTimes;
	readonly #findingsByItem: ReadonlyMap<string, readonly FindingOfItem[]>;

	constructor(work: WorkReading) {
		this.#usage = new UsageOnItems(work.runs);
		this.#times = new WorkTimes(work);
		this.#findingsByItem = groupBy(
			findingsOfAllIn(work.events),
			({ item }) => item,
		);
	}

	// All the money spent on the work item, sub-agents included, and the
	// working time of the sessions that held it, inside their claims. Neither
	// when no run has usage on it, as the Item page then has no data.
	getMoneyAndTime(item: string): MoneyAndTime {
		const usageOnItem = this.#usage.of(item);
		if (usageOnItem.length === 0) {
			return {};
		}
		return {
			costUsd: spendOf(usageOnItem).costUsd,
			workingMs: this.#times.getOnWorkItem(item).workingMs,
		};
	}

	countFindings(item: string): FindingCounts {
		return countFindings(this.#findingsOn(item));
	}

	countFaultsFoundBy(item: string, finder: string): number {
		return countFaultsFoundBy(this.#findingsOn(item), finder);
	}

	#findingsOn(item: string): readonly FindingOfItem[] {
		return this.#findingsByItem.get(item) ?? [];
	}
}
