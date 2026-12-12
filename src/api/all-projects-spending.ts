import type {
	ProjectSpending,
	Spending,
	SpendingMoment,
} from "../record/spending-reading.ts";
import { sum } from "../sum.ts";

// The spending of every project together, all read at one time: each figure
// of now is the sum of the projects' own, and the trace has a moment for each
// moment that the trace of any project has, oldest first, with the sum of the
// projects that have it.
export function allProjectsSpendingOf(
	spendings: readonly ProjectSpending[],
): ProjectSpending {
	return {
		now: sumOf(spendings.map(({ now }) => now)),
		trace: traceOf(spendings.flatMap(({ trace }) => trace)),
	};
}

function traceOf(moments: readonly SpendingMoment[]): SpendingMoment[] {
	const byMoment = Map.groupBy(moments, ({ at }) => at.toString());
	return [...byMoment]
		.map(([at, same]) => ({ at: Temporal.Instant.from(at), ...sumOf(same) }))
		.sort((one, other) => Temporal.Instant.compare(one.at, other.at));
}

function sumOf(figures: readonly Spending[]): Spending {
	return {
		costUsd: sum(figures.map(({ costUsd }) => costUsd)),
		outputTokens: sum(figures.map(({ outputTokens }) => outputTokens)),
		requests: sum(figures.map(({ requests }) => requests)),
	};
}
