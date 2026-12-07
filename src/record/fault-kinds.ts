import type { FindingUnderKind, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import {
	type FaultKind,
	FaultKindsReading,
	keyOf,
	type Unsorted,
} from "./fault-kinds-reading.ts";
import { FindingListedTwiceError } from "./finding-listed-twice-error.ts";
import { KindDoesNotFitError } from "./kind-does-not-fit-error.ts";
import type { Projects } from "./projects.ts";
import {
	findFirstProblem,
	LINE_TEXT_PROBLEMS,
	NAME_PROBLEMS,
	type ProblemFinder,
} from "./text-problems.ts";

export type NewFaultKind = {
	readonly project: string;
	readonly session: number;
	readonly name: string;
	readonly belongs: string;
};

export type NewSorting = {
	readonly project: string;
	readonly session: number;
	readonly findings: readonly FindingUnderKind[];
};

// How many findings changed their kind, and how many were under it already.
export type Sorting = {
	readonly sorted: number;
	readonly unchanged: number;
};

export type KindsAndUnsorted = {
	readonly kinds: readonly FaultKind[];
	readonly unsorted: Unsorted;
};

// A project's events, and what they tell of its kinds of fault, from one read.
export type KindsRead = {
	readonly events: readonly RecordedEvent[];
	readonly kinds: FaultKindsReading;
};

// Makes a project's kinds of fault and sorts its findings into them. Each
// call reads the project's events once, whatever the number of findings.
export class FaultKinds {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// Answers with the kind because the caller has no other way to learn its
	// number.
	make(newKind: NewFaultKind): FaultKind {
		requireKindFits(newKind);
		const reading = this.#read(newKind.project);
		reading.requireNameFree(newKind.name);
		const number = reading.nextKindNumber();
		this.#log.add(kindCreatedEvent(newKind, number));
		const { name, belongs } = newKind;
		return { number, name, belongs, faultsCaught: 0, findingsRejected: 0 };
	}

	// All of the findings are recorded, or none. Those under their kind
	// already are left out of the event.
	sort({ project, session, findings }: NewSorting): Sorting {
		requireListedOnce(findings);
		const reading = this.#read(project);
		for (const entry of findings) {
			reading.requireSortable(entry);
		}
		const changing = findings.filter((entry) => !reading.isUnderItsKind(entry));
		if (changing.length > 0) {
			this.#log.add(
				findingsSortedEvent({ project, session, findings: changing }),
			);
		}
		return {
			sorted: changing.length,
			unchanged: findings.length - changing.length,
		};
	}

	getKinds(project: string): readonly FaultKind[] {
		return this.#read(project).getKinds();
	}

	getUnsorted(project: string): Unsorted {
		return this.#read(project).getUnsorted();
	}

	getKindsAndUnsorted(project: string): KindsAndUnsorted {
		return kindsAndUnsortedIn(this.#read(project));
	}

	// The events come with the kinds, for a reader that needs more of them in
	// the same read.
	read(project: string): KindsRead {
		this.#projects.get(project);
		const events = this.#log.getEvents(project);
		return { events, kinds: new FaultKindsReading(project, events) };
	}

	#read(project: string): FaultKindsReading {
		return this.read(project).kinds;
	}
}

export function kindsAndUnsortedIn(kinds: FaultKindsReading): KindsAndUnsorted {
	return { kinds: kinds.getKinds(), unsorted: kinds.getUnsorted() };
}

// The name is judged before what belongs under it.
function requireKindFits({ name, belongs }: NewFaultKind): void {
	requireFieldFits("name", name, NAME_PROBLEMS);
	requireFieldFits("belongs", belongs, LINE_TEXT_PROBLEMS);
}

function requireFieldFits(
	field: string,
	value: string,
	problemFinders: readonly ProblemFinder[],
): void {
	const problem = findFirstProblem(value, problemFinders);
	if (problem !== undefined) {
		throw new KindDoesNotFitError(field, problem);
	}
}

function requireListedOnce(findings: readonly FindingUnderKind[]): void {
	const listed = new Set<string>();
	for (const entry of findings) {
		const key = keyOf(entry);
		if (listed.has(key)) {
			throw new FindingListedTwiceError(entry);
		}
		listed.add(key);
	}
}

function kindCreatedEvent(
	{ project, session, name, belongs }: NewFaultKind,
	number: number,
): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "kind-created",
		details: { kind: number, name, belongs },
	};
}

function findingsSortedEvent({
	project,
	session,
	findings,
}: NewSorting): NewEvent {
	return {
		project,
		actor: { kind: "session", session },
		kind: "findings-sorted",
		// Only the three fields, whatever else the caller's entries hold.
		details: {
			findings: findings.map(({ item, number, kind }) => ({
				item,
				number,
				kind,
			})),
		},
	};
}
