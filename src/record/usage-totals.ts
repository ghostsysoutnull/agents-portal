import type { Run, UsageEntry } from "./runs.ts";

// The tokens by kind and the estimated cost of some usage.
export type Spend = {
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
	readonly costUsd: number;
};

export type UsageTotal = Spend & {
	readonly model: string;
	readonly effort?: string;
	readonly requests: number;
};

export const NO_SPEND: Spend = {
	inputTokens: 0,
	outputTokens: 0,
	cacheReadTokens: 0,
	cacheCreationTokens: 0,
	costUsd: 0,
};

// One total for each model and effort, in the order they first appear. Usage
// with no effort has a total of its own.
export function totalsByModelAndEffort(
	entries: readonly UsageEntry[],
): readonly UsageTotal[] {
	const totals = new Map<string, UsageTotal>();
	for (const entry of entries) {
		const key = JSON.stringify([entry.model, entry.effort ?? null]);
		totals.set(key, added(totals.get(key) ?? noUsageOf(entry), entry));
	}
	return [...totals.values()];
}

// All four kinds.
export function tokensOf(spend: Spend): number {
	return (
		spend.inputTokens +
		spend.outputTokens +
		spend.cacheReadTokens +
		spend.cacheCreationTokens
	);
}

export function spendOf(entries: readonly UsageEntry[]): Spend {
	return entries.reduce(addedSpend, NO_SPEND);
}

export function addedSpend(spend: Spend, more: Spend): Spend {
	return {
		inputTokens: spend.inputTokens + more.inputTokens,
		outputTokens: spend.outputTokens + more.outputTokens,
		cacheReadTokens: spend.cacheReadTokens + more.cacheReadTokens,
		cacheCreationTokens: spend.cacheCreationTokens + more.cacheCreationTokens,
		costUsd: spend.costUsd + more.costUsd,
	};
}

function noUsageOf({ model, effort }: UsageEntry): UsageTotal {
	return {
		model,
		...(effort === undefined ? {} : { effort }),
		requests: 0,
		...NO_SPEND,
	};
}

function added(total: UsageTotal, entry: UsageEntry): UsageTotal {
	return {
		...total,
		...addedSpend(total, entry),
		requests: total.requests + 1,
	};
}

// Only the main runs' usage chooses a model and effort.
export function mainUsageOn(runs: readonly Run[], item: string): UsageEntry[] {
	return usageOn(
		runs.filter((run) => run.subAgentId === undefined),
		item,
	);
}

export function usageOn(runs: readonly Run[], item: string): UsageEntry[] {
	return runs.flatMap((run) =>
		run.usage.filter((entry) => entry.item === item),
	);
}
