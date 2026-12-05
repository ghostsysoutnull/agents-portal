import type { Run, UsageEntry } from "../record/runs.ts";
import { totalsByModelAndEffort } from "../record/usage-totals.ts";

// In an answer a run's usage is its totals by model and effort.

// On a session the run's session goes without saying.
export function runOfSessionAnswer({ session: _session, ...run }: Run) {
	return withTotals(run);
}

export function runOnWorkItemAnswer(run: Run) {
	return withTotals(run);
}

// The totals of the usage of the runs that belongs to no work item.
export function unassignedAnswer(runs: readonly Run[]) {
	return totalsByModelAndEffort(
		runs
			.flatMap((run) => run.usage)
			.filter((entry) => entry.item === undefined),
	);
}

function withTotals<Answered extends { usage: readonly UsageEntry[] }>(
	run: Answered,
) {
	return { ...run, usage: totalsByModelAndEffort(run.usage) };
}
