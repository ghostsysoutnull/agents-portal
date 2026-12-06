import { compareTimes, isBefore } from "./is-before.ts";
import type { UsageEntry } from "./runs.ts";
import { tokensOf } from "./usage-totals.ts";

export type ModelAndEffort = {
	readonly model?: string;
	readonly effort?: string;
};

// What a key of usage spent: its tokens, and when its first request was made.
type Spender = {
	readonly tokens: number;
	readonly firstMadeAt: Temporal.Instant;
};

// The model that spent the most tokens, and the effort that model spent the
// most tokens at. Neither when there is no usage.
export function chooseModelAndEffort(
	usage: readonly UsageEntry[],
): ModelAndEffort {
	const model = mostSpentBy(usage, (entry) => entry.model);
	if (model === undefined) {
		return {};
	}
	const effort = mostSpentBy(
		usage.filter((entry) => entry.model === model),
		(entry) => entry.effort,
	);
	return { model, ...(effort === undefined ? {} : { effort }) };
}

// More than one model spent on it.
export function isMixed(usage: readonly UsageEntry[]): boolean {
	return new Set(usage.map((entry) => entry.model)).size > 1;
}

// On a tie, the key whose first request was made earlier. Undefined when
// there is no usage, or when the key chosen is undefined.
function mostSpentBy<Key>(
	usage: readonly UsageEntry[],
	keyOf: (entry: UsageEntry) => Key,
): Key | undefined {
	const spenders = new Map<Key, Spender>();
	for (const entry of usage) {
		const key = keyOf(entry);
		spenders.set(key, addedTo(spenders.get(key), entry));
	}
	const [chosen] = [...spenders].sort(
		([, one], [, other]) =>
			other.tokens - one.tokens ||
			compareTimes(one.firstMadeAt, other.firstMadeAt),
	);
	return chosen?.[0];
}

function addedTo(spender: Spender | undefined, entry: UsageEntry): Spender {
	if (spender === undefined) {
		return { tokens: tokensOf(entry), firstMadeAt: entry.madeAt };
	}
	return {
		tokens: spender.tokens + tokensOf(entry),
		firstMadeAt: isBefore(entry.madeAt, spender.firstMadeAt)
			? entry.madeAt
			: spender.firstMadeAt,
	};
}
