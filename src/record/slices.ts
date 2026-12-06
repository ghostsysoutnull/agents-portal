import type { Actor, RecordedEvent, TitleAndDescription } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import {
	SliceOrderDoesNotFitError,
	type SliceOrderMisfits,
} from "./slice-order-does-not-fit-error.ts";
import {
	creationReading,
	editReading,
	getTitledThingIn,
	type NewTitledThing,
	type TitledKind,
	type TitledThing,
	TitledThings,
} from "./titled-things.ts";
import { UnknownSliceError } from "./unknown-slice-error.ts";

export type Slice = TitledThing;

export type NewSlice = NewTitledThing;

// A slice as a caller names it: by its project and its number.
export type SliceNamed = {
	readonly project: string;
	readonly slice: number;
};

// Of a slice's values, those the edit names.
export type SliceEdit = SliceNamed & Partial<TitleAndDescription>;

// The numbers of every slice of the project, in the order wanted.
export type SliceOrder = {
	readonly project: string;
	readonly slices: readonly number[];
};

// The events of one slice alone.
export type SliceEvent = Extract<
	RecordedEvent,
	{ kind: "slice-created" | "slice-edited" }
>;

export const SLICE_KIND: TitledKind = {
	createdEvent: (slice, values) => ({
		kind: "slice-created",
		details: { slice, ...values },
	}),
	editedEvent: (slice, values) => ({
		kind: "slice-edited",
		details: { slice, ...values },
	}),
	read(event) {
		if (event.kind === "slice-created") {
			return creationReading(event.details.slice, event.details);
		}
		if (event.kind === "slice-edited") {
			return editReading(event.details.slice, event.details);
		}
		return undefined;
	},
	unknown: (project, slice) => new UnknownSliceError(project, slice),
};

export class Slices {
	readonly #log: EventLog;
	readonly #slices: TitledThings;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#slices = new TitledThings(log, projects, SLICE_KIND);
	}

	// Answers with the number because the caller has no other way to learn it.
	// The new slice is last in the order.
	create(newSlice: NewSlice, actor: Actor): number {
		return this.#slices.create(newSlice, actor);
	}

	edit({ slice, ...edit }: SliceEdit, actor: Actor): void {
		this.#slices.edit({ ...edit, number: slice }, actor);
	}

	// Records nothing when the order is the one the slices have.
	setOrder(order: SliceOrder, actor: Actor): void {
		const { project, slices } = order;
		const current = this.getAll(project).map((slice) => slice.number);
		requireEverySliceOnce(current, slices);
		if (!isSameOrder(current, slices)) {
			this.#log.add({
				project,
				actor,
				kind: "slices-ordered",
				details: { slices },
			});
		}
	}

	// In their order.
	getAll(project: string): readonly Slice[] {
		const byNumber = new Map(
			this.#slices.getAll(project).map((slice) => [slice.number, slice]),
		);
		return orderIn(this.#log.getEvents(project)).flatMap(
			(number) => byNumber.get(number) ?? [],
		);
	}

	get({ project, slice }: SliceNamed): Slice {
		return this.#slices.get({ project, number: slice });
	}

	// Its creation, its edits and the placings that name it as the slice placed
	// in or the slice left, oldest first. An order names every slice, so it is
	// in no slice's history.
	getHistory(named: SliceNamed): readonly RecordedEvent[] {
		this.get(named);
		return this.#log
			.getEvents(named.project)
			.filter((event) => this.#namesSlice(event, named.slice));
	}

	#namesSlice(event: RecordedEvent, slice: number): boolean {
		if (event.kind === "item-placed") {
			return event.details.slice === slice || event.details.from === slice;
		}
		return this.#slices.isAbout(event, slice);
	}
}

// The slice as the events of its project tell it.
export function getSliceIn(
	events: readonly RecordedEvent[],
	{ project, slice }: SliceNamed,
): Slice {
	return getTitledThingIn(events, {
		named: { project, number: slice },
		kind: SLICE_KIND,
	});
}

function requireEverySliceOnce(
	current: readonly number[],
	wanted: readonly number[],
): void {
	const misfits = misfitsOf(current, wanted);
	if (Object.values(misfits).some((numbers) => numbers.length > 0)) {
		throw new SliceOrderDoesNotFitError(misfits);
	}
}

// A number that is not a slice is named as that alone, however often it is
// named.
function misfitsOf(
	current: readonly number[],
	wanted: readonly number[],
): SliceOrderMisfits {
	const isNamedTwice = (number: number) =>
		wanted.indexOf(number) !== wanted.lastIndexOf(number);
	return {
		leftOut: risingOnce(current.filter((number) => !wanted.includes(number))),
		namedTwice: risingOnce(current.filter(isNamedTwice)),
		notASlice: risingOnce(wanted.filter((number) => !current.includes(number))),
	};
}

function risingOnce(numbers: readonly number[]): number[] {
	return [...new Set(numbers)].sort((one, other) => one - other);
}

// Once the order names every slice once, the two are of one length.
function isSameOrder(
	current: readonly number[],
	wanted: readonly number[],
): boolean {
	return current.every((number, place) => wanted[place] === number);
}

// Until an order is set, the slices are in the order of their numbers, and a
// slice created after one was set goes last.
function orderIn(events: readonly RecordedEvent[]): readonly number[] {
	let order: readonly number[] = [];
	for (const event of events) {
		if (event.kind === "slice-created") {
			order = [...order, event.details.slice];
		} else if (event.kind === "slices-ordered") {
			order = event.details.slices;
		}
	}
	return order;
}
