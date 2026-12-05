import type { UsageEntry } from "./runs.ts";

export type UsageTotal = {
	readonly model: string;
	readonly effort?: string;
	readonly requests: number;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
	readonly costUsd: number;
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

function noUsageOf({ model, effort }: UsageEntry): UsageTotal {
	return {
		model,
		...(effort === undefined ? {} : { effort }),
		requests: 0,
		inputTokens: 0,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheCreationTokens: 0,
		costUsd: 0,
	};
}

function added(total: UsageTotal, entry: UsageEntry): UsageTotal {
	return {
		...total,
		requests: total.requests + 1,
		inputTokens: total.inputTokens + entry.inputTokens,
		outputTokens: total.outputTokens + entry.outputTokens,
		cacheReadTokens: total.cacheReadTokens + entry.cacheReadTokens,
		cacheCreationTokens: total.cacheCreationTokens + entry.cacheCreationTokens,
		costUsd: total.costUsd + entry.costUsd,
	};
}
