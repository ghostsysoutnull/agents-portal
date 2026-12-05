import {
	type Actor,
	type RecordedEvent,
	SLICE_EDITABLE_FIELDS,
	type SliceEditedDetails,
	type SliceValues,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import {
	SliceOrderDoesNotFitError,
	type SliceOrderMisfits,
} from "./slice-order-does-not-fit-error.ts";
import { UnknownSliceError } from "./unknown-slice-error.ts";
import { valuesThatDiffer } from "./values-that-differ.ts";

export type Slice = { readonly number: number } & SliceValues;

export type NewSlice = { readonly project: string } & SliceValues;

// A slice as a caller names it: by its project and its number.
export type SliceNamed = {
	readonly project: string;
	readonly slice: number;
};

// Of a slice's values, those the edit names.
export type SliceEdit = SliceNamed & Partial<SliceValues>;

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

export class Slices {
	readonly #log: EventLog;
	readonly #projects: Projects;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#projects = projects;
	}

	// Answers with the number because the caller has no other way to learn it.
	create(newSlice: NewSlice, actor: Actor): number {
		const { project, title, description } = newSlice;
		const slice = this.getAll(project).length + 1;
		this.#log.add({
			project,
			actor,
			kind: "slice-created",
			details: { slice, title, description },
		});
		return slice;
	}

	// Records only the values that differ from the ones the slice has, and
	// nothing when none does.
	edit(edit: SliceEdit, actor: Actor): void {
		const { project, slice, ...values } = edit;
		const differing = valuesThatDiffer(
			SLICE_EDITABLE_FIELDS,
			this.get({ project, slice }),
			values,
		);
		if (Object.keys(differing).length > 0) {
			this.#log.add({
				project,
				actor,
				kind: "slice-edited",
				details: { slice, ...differing },
			});
		}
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
		this.#projects.get(project);
		return slicesIn(this.#log.getEvents(project));
	}

	get(named: SliceNamed): Slice {
		this.#projects.get(named.project);
		return getSliceIn(this.#log.getEvents(named.project), named);
	}

	// Its creation, its edits and the placings that name it as the slice placed
	// in or the slice left, oldest first. An order names every slice, so it is
	// in no slice's history.
	getHistory(named: SliceNamed): readonly RecordedEvent[] {
		this.get(named);
		return this.#log
			.getEvents(named.project)
			.filter((event) => namesSlice(event, named.slice));
	}
}

// The slice as the events of its project tell it.
export function getSliceIn(
	events: readonly RecordedEvent[],
	named: SliceNamed,
): Slice {
	const slice = slicesIn(events).find(
		(candidate) => candidate.number === named.slice,
	);
	if (!slice) {
		throw new UnknownSliceError(named.project, named.slice);
	}
	return slice;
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

function namesSlice(event: RecordedEvent, slice: number): boolean {
	if (event.kind === "item-placed") {
		return event.details.slice === slice || event.details.from === slice;
	}
	return isSliceEvent(event) && event.details.slice === slice;
}

function isSliceEvent(event: RecordedEvent): event is SliceEvent {
	return event.kind === "slice-created" || event.kind === "slice-edited";
}

// Until an order is set, the slices are in the order of their numbers, and a
// slice created after one was set goes last.
function slicesIn(events: readonly RecordedEvent[]): Slice[] {
	const slices = new Map<number, Slice>();
	let order: readonly number[] = [];
	for (const event of events) {
		if (event.kind === "slice-created") {
			const { slice, ...values } = event.details;
			slices.set(slice, { number: slice, ...values });
			order = [...order, slice];
		} else if (event.kind === "slice-edited") {
			applyEdit(slices, event.details);
		} else if (event.kind === "slices-ordered") {
			order = event.details.slices;
		}
	}
	return order.flatMap((number) => slices.get(number) ?? []);
}

function applyEdit(
	slices: Map<number, Slice>,
	{ slice, ...values }: SliceEditedDetails,
): void {
	const edited = slices.get(slice);
	if (edited) {
		slices.set(slice, { ...edited, ...values });
	}
}
