import { sum } from "../sum.ts";
import { compareText } from "./compare-text.ts";
import { isBefore } from "./is-before.ts";
import {
	byTimeMade,
	type WorkItemRework,
	type WorkOnItem,
	workingOf,
} from "./rework.ts";
import type { UsageEntry } from "./runs.ts";
import { totalsByModelAndEffort } from "./usage-totals.ts";

// The rework of every work item of a project in a period, from the rework
// each one has on the whole record: where a run's rework starts does not
// depend on the period.
export function projectReworkOf(
	reworksOfItems: readonly (readonly WorkOnItem[])[],
	from?: Temporal.Instant,
): WorkItemRework {
	const usage = reworksOfItems
		.flat()
		.flatMap((rework) => rework.usage)
		.filter((entry) => from === undefined || !isBefore(entry.madeAt, from))
		.sort(byTimeMadeThenModelAndEffort);
	return {
		usage: totalsByModelAndEffort(usage),
		workingMs: sum(
			reworksOfItems.map((reworks) => {
				const working = workingOf(reworks);
				return (
					from === undefined ? working : working.startingAt(from)
				).lengthMs();
			}),
		),
	};
}

// A total with no effort comes before one of its model with an effort.
function byTimeMadeThenModelAndEffort(
	one: UsageEntry,
	other: UsageEntry,
): number {
	return (
		byTimeMade(one, other) ||
		compareText(one.model, other.model) ||
		compareText(one.effort, other.effort)
	);
}
