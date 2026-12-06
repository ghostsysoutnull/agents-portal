import { compareText } from "./compare-text.ts";
import type { FindingAndModels } from "./finding-models.ts";
import { type Finding, isFault } from "./findings.ts";

// Whose work faults were in, on one model and effort.
export type FaultsByRow = {
	readonly countsAgainst: string;
	readonly model?: string;
	readonly effort?: string;
	readonly faultsCaught: number;
	readonly mixedFindings: number;
	readonly foundBy: readonly {
		readonly name: string;
		readonly count: number;
	}[];
};

// What one name, on one model and effort, found.
export type FinderRow = {
	readonly foundBy: string;
	readonly model?: string;
	readonly effort?: string;
	readonly faultsFound: number;
	readonly findingsRejected: number;
	readonly findingsForLater: number;
	readonly mixedFindings: number;
};

// The counts and the two lists of the findings recorded in a period.
export type FindingTotals = {
	readonly faultsCaught: number;
	readonly findingsRejected: number;
	readonly faultsBy: readonly FaultsByRow[];
	readonly finders: readonly FinderRow[];
};

// A side of a finding: the name, and the model and effort it has, if any.
type Who = {
	readonly name: string;
	readonly model?: string;
	readonly effort?: string;
	readonly isMixed: boolean;
};

type WhoOf = (entry: FindingAndModels) => Who;

type Group = {
	readonly who: Who;
	readonly entries: readonly FindingAndModels[];
};

export function findingTotalsOf(
	findings: readonly FindingAndModels[],
): FindingTotals {
	const faults = faultsIn(findings);
	return {
		faultsCaught: faults.length,
		findingsRejected: findings.filter(isRejected).length,
		faultsBy: groupedBy(faults, countsAgainstOf).map(faultsByRowOf),
		finders: groupedBy(findings, foundByOf).map(finderRowOf),
	};
}

export function faultsIn(
	findings: readonly FindingAndModels[],
): FindingAndModels[] {
	return findings.filter(({ finding }) => isFault(finding));
}

export function isRejected({ finding }: FindingAndModels): boolean {
	return finding.rejected === true;
}

function isForLater({ finding }: FindingAndModels): boolean {
	return finding.forLater !== undefined;
}

function foundByOf({ finding, models }: FindingAndModels): Who {
	return {
		name: finding.foundBy,
		...modelFields(models.foundByModel, models.foundByEffort),
		isMixed: models.foundByMixed === true,
	};
}

// A fault always names whom it counts against. The empty name is for a finding
// that is no fault, which nobody asks.
export function countsAgainstNameOf({ countsAgainst }: Finding): string {
	return countsAgainst ?? "";
}

// Only a fault is asked whom it counts against.
function countsAgainstOf({ finding, models }: FindingAndModels): Who {
	return {
		name: countsAgainstNameOf(finding),
		...modelFields(models.countsAgainstModel, models.countsAgainstEffort),
		isMixed: models.countsAgainstMixed === true,
	};
}

function modelFields(
	model?: string,
	effort?: string,
): { model?: string; effort?: string } {
	return {
		...(model === undefined ? {} : { model }),
		...(effort === undefined ? {} : { effort }),
	};
}

// By name, then model, then effort.
function groupedBy(
	entries: readonly FindingAndModels[],
	whoOf: WhoOf,
): Group[] {
	const groups = new Map<string, { who: Who; entries: FindingAndModels[] }>();
	for (const entry of entries) {
		const who = whoOf(entry);
		const key = JSON.stringify([who.name, who.model, who.effort]);
		const group = groups.get(key) ?? { who, entries: [] };
		group.entries.push(entry);
		groups.set(key, group);
	}
	return [...groups.values()].sort(byWho);
}

function byWho(one: Group, other: Group): number {
	return (
		compareText(one.who.name, other.who.name) ||
		compareText(one.who.model, other.who.model) ||
		compareText(one.who.effort, other.who.effort)
	);
}

function faultsByRowOf({ who, entries }: Group): FaultsByRow {
	return {
		countsAgainst: who.name,
		...modelFields(who.model, who.effort),
		faultsCaught: entries.length,
		mixedFindings: countMixed(entries, countsAgainstOf),
		foundBy: foundByCountsOf(entries),
	};
}

function finderRowOf({ who, entries }: Group): FinderRow {
	return {
		foundBy: who.name,
		...modelFields(who.model, who.effort),
		faultsFound: faultsIn(entries).length,
		findingsRejected: entries.filter(isRejected).length,
		findingsForLater: entries.filter(isForLater).length,
		mixedFindings: countMixed(entries, foundByOf),
	};
}

function countMixed(
	entries: readonly FindingAndModels[],
	whoOf: WhoOf,
): number {
	return entries.filter((entry) => whoOf(entry).isMixed).length;
}

// One entry for each name, by name. The finder's model does not split it.
function foundByCountsOf(
	entries: readonly FindingAndModels[],
): FaultsByRow["foundBy"] {
	const counts = new Map<string, number>();
	for (const { finding } of entries) {
		counts.set(finding.foundBy, (counts.get(finding.foundBy) ?? 0) + 1);
	}
	return [...counts]
		.map(([name, count]) => ({ name, count }))
		.sort((one, other) => compareText(one.name, other.name));
}
