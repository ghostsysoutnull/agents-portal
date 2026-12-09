import type { Actor, RecordedEvent, TitleAndDescription } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { groupRecording } from "./group-recording.ts";
import type { GroupNamedBy } from "./groups.ts";
import { type Group, Groups, type NewGroup } from "./groups.ts";
import type { Projects } from "./projects.ts";
import {
	SliceOrderDoesNotFitError,
	type SliceOrderMisfits,
} from "./slice-order-does-not-fit-error.ts";
import { UnknownSliceError } from "./unknown-slice-error.ts";

export type Slice = Group;

export type NewSlice = NewGroup;

// A slice as a caller names it: by its project and its number.
export type SliceNamed = GroupNamedBy<"slice">;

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
	{
		kind:
			| "slice-created"
			| "slice-edited"
			| "slice-archived"
			| "slice-restored";
	}
>;

export const SLICE_RECORDING = groupRecording(
	"slice",
	(project, slice) => new UnknownSliceError(project, slice),
);

export class Slices {
	readonly #log: EventLog;
	readonly #slices: Groups;

	constructor(log: EventLog, projects: Projects) {
		this.#log = log;
		this.#slices = new Groups(log, projects, SLICE_RECORDING);
	}

	// Answers with the number because the caller has no other way to learn it.
	// The new slice is last in the order.
	create(newSlice: NewSlice, actor: Actor): number {
		return this.#slices.create(newSlice, actor);
	}

	edit({ slice, ...edit }: SliceEdit, actor: Actor): void {
		this.#slices.edit({ ...edit, number: slice }, actor);
	}

	// Records nothing when the slice is archived already. Whether it may be
	// archived is the archive's to judge.
	archive({ project, slice }: SliceNamed, actor: Actor): void {
		this.#slices.archive({ project, number: slice }, actor);
	}

	// Records nothing when the slice is not archived. The slice brought back
	// goes last in the order.
	restore({ project, slice }: SliceNamed, actor: Actor): void {
		this.#slices.restore({ project, number: slice }, actor);
	}

	// Records nothing when the order is the one the slices have. An archived
	// slice is in no order.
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

	// In their order, without the archived.
	getAll(project: string): readonly Slice[] {
		const byNumber = new Map(
			this.#slices.getAll(project).map((slice) => [slice.number, slice]),
		);
		return orderIn(this.#log.getEvents(project)).flatMap(
			(number) => byNumber.get(number) ?? [],
		);
	}

	// In their order, and the archived after them in the order of their
	// numbers.
	getAllWithArchived(project: string): readonly Slice[] {
		return [...this.getAll(project), ...this.getArchived(project)];
	}

	// In the order of their numbers.
	getArchived(project: string): readonly Slice[] {
		return this.#slices.getArchived(project);
	}

	// The archived included.
	get({ project, slice }: SliceNamed): Slice {
		return this.#slices.get({ project, number: slice });
	}

	isArchived({ project, slice }: SliceNamed): boolean {
		return this.#slices.isArchived({ project, number: slice });
	}

	// Its creation, its edits, its archivings and bringings back, and the
	// placings that name it as the slice placed in or the slice left, oldest
	// first. An order names every slice, so it is in no slice's history.
	getHistory({ project, slice }: SliceNamed): readonly RecordedEvent[] {
		return this.#slices.getHistory({ project, number: slice });
	}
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
// slice created or brought back after that goes last. An archived slice keeps
// its place here, and the list leaves it out.
function orderIn(events: readonly RecordedEvent[]): readonly number[] {
	let order: readonly number[] = [];
	for (const event of events) {
		if (event.kind === "slice-created" || event.kind === "slice-restored") {
			const { slice } = event.details;
			order = [...order.filter((number) => number !== slice), slice];
		} else if (event.kind === "slices-ordered") {
			order = event.details.slices;
		}
	}
	return order;
}
