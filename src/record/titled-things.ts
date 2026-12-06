import {
	type Actor,
	type EventBody,
	type RecordedEvent,
	TITLE_AND_DESCRIPTION_FIELDS,
	type TitleAndDescription,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import { valuesThatDiffer } from "./values-that-differ.ts";

// A thing of a project with a number, a title and a description: a slice or
// an epic.
export type TitledThing = { readonly number: number } & TitleAndDescription;

export type NewTitledThing = { readonly project: string } & TitleAndDescription;

export type TitledNamed = {
	readonly project: string;
	readonly number: number;
};

// Of a titled thing's values, those the edit names.
export type TitledEdit = TitledNamed & Partial<TitleAndDescription>;

// What an event of a titled kind says: a thing created, or the values of an
// edit.
export type TitledReading =
	| { readonly change: "created"; readonly thing: TitledThing }
	| {
			readonly change: "edited";
			readonly number: number;
			readonly values: Partial<TitleAndDescription>;
	  };

// A work item placed in a thing of one kind, moved from one, or taken out of
// one: the number placed in, absent when it is taken out, and the one left,
// absent when it was in none.
export type PlacingEnds = {
	readonly item: string;
	readonly into?: number;
	readonly from?: number;
};

// One kind of titled thing: how its events and the placings of work items in
// it are written and read, and how a number its project has none of is
// refused.
export interface TitledKind {
	createdEvent(number: number, values: TitleAndDescription): EventBody;
	editedEvent(number: number, values: Partial<TitleAndDescription>): EventBody;
	// Undefined for an event of any other kind.
	read(event: RecordedEvent): TitledReading | undefined;
	placedEvent(placing: PlacingEnds): EventBody;
	// Undefined for an event that is no placing in a thing of the kind.
	readPlacing(event: RecordedEvent): PlacingEnds | undefined;
	unknown(project: string, number: number | string): Error;
}

// The things of one titled kind, each numbered within its project from 1 in
// the order they were created.
export class TitledThings {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #kind: TitledKind;

	constructor(log: EventLog, projects: Projects, kind: TitledKind) {
		this.#log = log;
		this.#projects = projects;
		this.#kind = kind;
	}

	// Answers with the number because the caller has no other way to learn it.
	create(newThing: NewTitledThing, actor: Actor): number {
		const { project, title, description } = newThing;
		const number = this.getAll(project).length + 1;
		const created = this.#kind.createdEvent(number, { title, description });
		this.#log.add({ project, actor, ...created });
		return number;
	}

	// Records only the values that differ from the ones the thing has, and
	// nothing when none does.
	edit(edit: TitledEdit, actor: Actor): void {
		const { project, number, ...values } = edit;
		const differing = valuesThatDiffer(
			TITLE_AND_DESCRIPTION_FIELDS,
			this.get({ project, number }),
			values,
		);
		if (Object.keys(differing).length > 0) {
			const edited = this.#kind.editedEvent(number, differing);
			this.#log.add({ project, actor, ...edited });
		}
	}

	// In the order of their numbers.
	getAll(project: string): readonly TitledThing[] {
		this.#projects.get(project);
		return titledThingsIn(this.#log.getEvents(project), this.#kind);
	}

	get(named: TitledNamed): TitledThing {
		this.#projects.get(named.project);
		return getTitledThingIn(this.#log.getEvents(named.project), {
			named,
			kind: this.#kind,
		});
	}

	// Its creation, its edits and the placings that name it as the thing
	// placed in or the thing left, oldest first.
	getHistory(named: TitledNamed): readonly RecordedEvent[] {
		this.get(named);
		return this.#log
			.getEvents(named.project)
			.filter((event) => this.#isInHistory(event, named.number));
	}

	#isInHistory(event: RecordedEvent, number: number): boolean {
		const reading = this.#kind.read(event);
		const placing = this.#kind.readPlacing(event);
		const isAbout = reading !== undefined && numberOf(reading) === number;
		const isPlacing = placing?.into === number || placing?.from === number;
		return isAbout || isPlacing;
	}
}

// The thing named as the events of its project tell it.
export function getTitledThingIn(
	events: readonly RecordedEvent[],
	{ named, kind }: { readonly named: TitledNamed; readonly kind: TitledKind },
): TitledThing {
	const thing = titledThingsIn(events, kind).find(
		(candidate) => candidate.number === named.number,
	);
	if (!thing) {
		throw kind.unknown(named.project, named.number);
	}
	return thing;
}

// In the order of their numbers, which is the order they were created in.
export function titledThingsIn(
	events: readonly RecordedEvent[],
	kind: TitledKind,
): TitledThing[] {
	const things = new Map<number, TitledThing>();
	for (const event of events) {
		const reading = kind.read(event);
		if (reading?.change === "created") {
			things.set(reading.thing.number, reading.thing);
		} else if (reading?.change === "edited") {
			applyEdit(things, reading);
		}
	}
	return [...things.values()];
}

// The reading of an event that creates the thing, without the event's other
// details.
export function creationReading(
	number: number,
	{ title, description }: TitleAndDescription,
): TitledReading {
	return { change: "created", thing: { number, title, description } };
}

// The reading of an event that edits the thing, with only the values it
// holds.
export function editReading(
	number: number,
	details: Partial<TitleAndDescription>,
): TitledReading {
	const values = Object.fromEntries(
		TITLE_AND_DESCRIPTION_FIELDS.filter((field) => field in details).map(
			(field) => [field, details[field]],
		),
	);
	return { change: "edited", number, values };
}

// A field of an event's details, left out when its value is absent: no event
// holds an absent value as a field. A key computed from a type parameter is
// typed as any text, hence the assertion.
export function presentAs<Field extends string>(
	field: Field,
	value: number | undefined,
): Partial<Record<Field, number>> {
	return value === undefined
		? {}
		: ({ [field]: value } as Record<Field, number>);
}

function numberOf(reading: TitledReading): number {
	return reading.change === "created" ? reading.thing.number : reading.number;
}

function applyEdit(
	things: Map<number, TitledThing>,
	{ number, values }: Extract<TitledReading, { change: "edited" }>,
): void {
	const edited = things.get(number);
	if (edited) {
		things.set(number, { ...edited, ...values });
	}
}
