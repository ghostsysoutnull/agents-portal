import { keyOf } from "./fault-kinds-reading.ts";
import {
	type FindingWithModels,
	modelsOfFinding,
	runsOnlyOnItem,
} from "./finding-models.ts";
import { findingsOfAllIn } from "./findings.ts";
import type { RetrospectiveSpans } from "./retrospective-spans.ts";
import type { Run } from "./runs.ts";
import { getWorkItem, type WorkItemsById } from "./work-since-last.ts";

// The kind a finding is under now, and the retrospective whose sorting put it
// there.
export type KindNow = {
	readonly kind: number;
	readonly name: string;
	readonly retrospective: number;
};

// A finding as it stands now, under the kind a retrospective gave it. `movedTo`
// is absent when the kind now is that one.
export type FindingOfKind = FindingWithModels & {
	readonly item: string;
	readonly itemTitle: string;
	readonly movedTo?: KindNow;
};

export type KindOfRetrospective = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	// Only when the retrospective made it.
	readonly made?: true;
	readonly findings: readonly FindingOfKind[];
};

type KindMade = Pick<KindOfRetrospective, "number" | "name" | "belongs">;

// The kind a sorting put a finding under, and the retrospective it was made in.
type SortedUnder = { readonly kind: number; readonly retrospective: number };

// Where each finding was put, by its key: by the last sorting of the span, and
// by the last sorting of all.
type Sortings = {
	readonly inSpan: ReadonlyMap<string, number>;
	readonly now: ReadonlyMap<string, SortedUnder>;
};

// What a retrospective's kinds are read from, the project's runs included.
export type KindsReading = {
	readonly spans: RetrospectiveSpans;
	readonly workItems: WorkItemsById;
	readonly runs: readonly Run[];
};

// The kinds under which the retrospective's last sorting left a finding that
// is not withdrawn, and the kinds it made, by name as text is ordered. The
// findings come from one pass over the events.
export function kindsOfRetrospective(
	retrospective: number,
	reading: KindsReading,
): KindOfRetrospective[] {
	const { spans } = reading;
	const kinds = kindsMadeIn(retrospective, reading);
	const sortings = sortingsIn(retrospective, spans);
	const findings = findingsUnderKindsIn(sortings, kinds.all, reading);
	return [...kinds.all.values()]
		.filter(({ number }) => kinds.madeHere.has(number) || findings.has(number))
		.map((kind) => ({
			...kind,
			...(kinds.madeHere.has(kind.number) ? { made: true as const } : {}),
			findings: findings.get(kind.number) ?? [],
		}))
		.sort(byName);
}

function kindsMadeIn(retrospective: number, { spans }: KindsReading) {
	const all = new Map<number, KindMade>();
	const madeHere = new Set<number>();
	for (const [position, event] of spans.events.entries()) {
		if (event.kind === "kind-created") {
			const { kind, name, belongs } = event.details;
			all.set(kind, { number: kind, name, belongs });
			if (spans.isInSpanOf(retrospective, position)) {
				madeHere.add(kind);
			}
		}
	}
	return { all, madeHere };
}

function sortingsIn(
	retrospective: number,
	spans: RetrospectiveSpans,
): Sortings {
	const inSpan = new Map<string, number>();
	const now = new Map<string, SortedUnder>();
	for (const [position, event] of spans.events.entries()) {
		if (event.kind === "findings-sorted") {
			for (const entry of event.details.findings) {
				const sortedIn = spans.numberAt(position);
				now.set(keyOf(entry), { kind: entry.kind, retrospective: sortedIn });
				if (sortedIn === retrospective) {
					inSpan.set(keyOf(entry), entry.kind);
				}
			}
		}
	}
	return { inSpan, now };
}

// By kind, each list in the order the record holds findings.
function findingsUnderKindsIn(
	sortings: Sortings,
	kinds: ReadonlyMap<number, KindMade>,
	reading: KindsReading,
): Map<number, FindingOfKind[]> {
	const runsOfItem = new Map<string, Run[]>();
	const under = new Map<number, FindingOfKind[]>();
	for (const { item, finding, isWithdrawn } of findingsOfAllIn(
		reading.spans.events,
	)) {
		const key = keyOf({ item, number: finding.number });
		const kind = sortings.inSpan.get(key);
		if (kind === undefined || isWithdrawn) {
			continue;
		}
		const runs = runsOfItem.get(item) ?? runsOnlyOnItem(reading.runs, item);
		runsOfItem.set(item, runs);
		const list = under.get(kind) ?? [];
		under.set(kind, list);
		list.push({
			...finding,
			...modelsOfFinding(finding, runs),
			item,
			itemTitle: getWorkItem(reading.workItems, item).title,
			...movedToOf(sortings.now.get(key), kind, kinds),
		});
	}
	return under;
}

function movedToOf(
	now: SortedUnder | undefined,
	kind: number,
	kinds: ReadonlyMap<number, KindMade>,
): { movedTo?: KindNow } {
	const made = now === undefined ? undefined : kinds.get(now.kind);
	if (now === undefined || made === undefined || now.kind === kind) {
		return {};
	}
	return {
		movedTo: {
			kind: now.kind,
			name: made.name,
			retrospective: now.retrospective,
		},
	};
}

// One code unit after another, as the Quality page orders kinds.
function byName(one: KindMade, other: KindMade): number {
	if (one.name === other.name) {
		return 0;
	}
	return one.name < other.name ? -1 : 1;
}
