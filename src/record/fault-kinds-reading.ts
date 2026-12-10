import type { FindingNamed, FindingUnderKind, RecordedEvent } from "./event.ts";
import { FindingForLaterNotSortedError } from "./finding-for-later-not-sorted-error.ts";
import { FindingWithdrawnError } from "./finding-withdrawn-error.ts";
import { type FindingOfItem, findingsOfAllIn, isFault } from "./findings.ts";
import { KindNameTakenError } from "./kind-name-taken-error.ts";
import { UnknownFindingError } from "./unknown-finding-error.ts";
import { UnknownKindError } from "./unknown-kind-error.ts";
import { UnknownWorkItemError } from "./unknown-work-item-error.ts";

// The most findings under no kind that are listed at a time, and that one
// sorting takes.
export const MOST_FINDINGS_AT_A_TIME = 200;

// A kind of fault, with the findings under it now.
export type FaultKind = {
	readonly number: number;
	readonly name: string;
	readonly belongs: string;
	readonly faultsCaught: number;
	readonly findingsRejected: number;
};

// A fault, with whom it counts against, or a rejected finding.
export type UnsortedFinding = {
	readonly item: string;
	readonly number: number;
	readonly at: Temporal.Instant;
	readonly foundBy: string;
	readonly text: string;
	readonly countsAgainst?: string;
	readonly rejected?: true;
};

// The oldest findings under no kind, and how many more there are.
export type Unsorted = {
	readonly findings: readonly UnsortedFinding[];
	readonly rest: number;
};

type KindMade = Pick<FaultKind, "number" | "name" | "belongs">;

// The faults caught and the findings rejected among some findings.
export type FindingCounts = Pick<
	FaultKind,
	"faultsCaught" | "findingsRejected"
>;

// A finding with the kind it is under now, absent when it is under none.
type FindingWithKind = FindingOfItem & { readonly kind?: number };

// What one read of a project's events tells of its kinds of fault and of the
// findings sorted into them. A finding to sort is a fault or a rejected
// finding that is not withdrawn.
export class FaultKindsReading {
	readonly #project: string;
	readonly #kinds: readonly KindMade[];
	// By work item and number, in the order recorded.
	readonly #findings: ReadonlyMap<string, FindingWithKind>;
	readonly #workItemIds: ReadonlySet<string>;

	constructor(project: string, events: readonly RecordedEvent[]) {
		this.#project = project;
		this.#kinds = events.flatMap(kindMadeIn);
		this.#findings = findingsWithKindsIn(events);
		this.#workItemIds = new Set(events.flatMap(createdWorkItemIn));
	}

	// In the order of their numbers.
	getKinds(): FaultKind[] {
		const findings = [...this.#findings.values()];
		return this.#kinds.map((kind) => ({
			...kind,
			...countFindings(findings.filter((found) => found.kind === kind.number)),
		}));
	}

	// Oldest first.
	getUnsorted(): Unsorted {
		const unsorted = this.#findingsToSort().filter(
			(found) => found.kind === undefined,
		);
		return {
			findings: unsorted
				.slice(0, MOST_FINDINGS_AT_A_TIME)
				.map(unsortedFindingOf),
			rest: Math.max(0, unsorted.length - MOST_FINDINGS_AT_A_TIME),
		};
	}

	nextKindNumber(): number {
		return this.#kinds.length + 1;
	}

	// Two names are the same when they are equal in lower case.
	requireNameFree(name: string): void {
		const taken = this.#kinds.find(
			(kind) => kind.name.toLowerCase() === name.toLowerCase(),
		);
		if (taken !== undefined) {
			throw new KindNameTakenError(taken.number, taken.name);
		}
	}

	// The finding is judged before its kind.
	requireSortable(entry: FindingUnderKind): void {
		this.#getToSort(entry);
		this.requireKind(entry.kind);
	}

	requireKind(number: number): void {
		this.#getKind(number);
	}

	getKindName(number: number): string {
		return this.#getKind(number).name;
	}

	#getKind(number: number): KindMade {
		const kind = this.#kinds.find((made) => made.number === number);
		if (kind === undefined) {
			throw new UnknownKindError(this.#project, number);
		}
		return kind;
	}

	// The faults and the rejected findings under the kind on the work items.
	countUnderKind(kind: number, items: ReadonlySet<string>): number {
		return this.#countOn(items, (found) => found.kind === kind);
	}

	countUnsorted(items: ReadonlySet<string>): number {
		return this.#countOn(items, (found) => found.kind === undefined);
	}

	#countOn(
		items: ReadonlySet<string>,
		isCounted: (found: FindingWithKind) => boolean,
	): number {
		return this.#findingsToSort().filter(
			(found) => items.has(found.item) && isCounted(found),
		).length;
	}

	isUnderItsKind(entry: FindingUnderKind): boolean {
		return this.#findings.get(keyOf(entry))?.kind === entry.kind;
	}

	#getToSort(named: FindingNamed): FindingWithKind {
		if (!this.#workItemIds.has(named.item)) {
			throw new UnknownWorkItemError(named.item);
		}
		const found = this.#findings.get(keyOf(named));
		if (found === undefined) {
			throw new UnknownFindingError(named.item, named.number);
		}
		if (found.isWithdrawn) {
			throw new FindingWithdrawnError(named.item, named.number);
		}
		if (found.finding.forLater !== undefined) {
			throw new FindingForLaterNotSortedError(named);
		}
		return found;
	}

	#findingsToSort(): FindingWithKind[] {
		return [...this.#findings.values()].filter(isToSort);
	}
}

// As the kinds count the findings under them: a withdrawn finding and one
// for later count in neither.
export function countFindings(
	findings: readonly FindingOfItem[],
): FindingCounts {
	return {
		faultsCaught: faultsIn(findings).length,
		findingsRejected: findings
			.filter(isToSort)
			.filter(({ finding }) => finding.rejected === true).length,
	};
}

// The faults among the findings that the finder found, named word for word.
export function countFaultsFoundBy(
	findings: readonly FindingOfItem[],
	finder: string,
): number {
	return faultsIn(findings).filter(({ finding }) => finding.foundBy === finder)
		.length;
}

function faultsIn(findings: readonly FindingOfItem[]): FindingOfItem[] {
	return findings.filter(isToSort).filter(({ finding }) => isFault(finding));
}

function isToSort({ finding, isWithdrawn }: FindingOfItem): boolean {
	return !isWithdrawn && finding.forLater === undefined;
}

function kindMadeIn(event: RecordedEvent): KindMade[] {
	if (event.kind !== "kind-created") {
		return [];
	}
	const { kind, name, belongs } = event.details;
	return [{ number: kind, name, belongs }];
}

function createdWorkItemIn(event: RecordedEvent): string[] {
	return event.kind === "item-created" ? [event.details.item] : [];
}

function findingsWithKindsIn(
	events: readonly RecordedEvent[],
): Map<string, FindingWithKind> {
	const kindOf = kindsOfFindingsIn(events);
	return new Map(
		findingsOfAllIn(events).map((found) => {
			const key = keyOf({ item: found.item, number: found.finding.number });
			const kind = kindOf.get(key);
			return [key, kind === undefined ? found : { ...found, kind }];
		}),
	);
}

// The later sorting of a finding holds.
function kindsOfFindingsIn(
	events: readonly RecordedEvent[],
): Map<string, number> {
	const kindOf = new Map<string, number>();
	for (const event of events) {
		if (event.kind === "findings-sorted") {
			for (const entry of event.details.findings) {
				kindOf.set(keyOf(entry), entry.kind);
			}
		}
	}
	return kindOf;
}

// A finding's work item and number, as one text.
export function keyOf({ item, number }: FindingNamed): string {
	return `${item}/${number}`;
}

function unsortedFindingOf({
	item,
	finding,
}: FindingWithKind): UnsortedFinding {
	const { number, at, foundBy, text, countsAgainst, rejected } = finding;
	return {
		item,
		number,
		at,
		foundBy,
		text,
		...(countsAgainst === undefined ? {} : { countsAgainst }),
		...(rejected === true ? { rejected } : {}),
	};
}
