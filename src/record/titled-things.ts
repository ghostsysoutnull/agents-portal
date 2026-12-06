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

// One kind of titled thing: how its events are written and read, and how a
// number its project has none of is refused.
export interface TitledKind {
	createdEvent(number: number, values: TitleAndDescription): EventBody;
	editedEvent(number: number, values: Partial<TitleAndDescription>): EventBody;
	// Undefined for an event of any other kind.
	read(event: RecordedEvent): TitledReading | undefined;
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

	// Its creation and its edits, oldest first.
	getHistory(named: TitledNamed): readonly RecordedEvent[] {
		this.get(named);
		return this.#log
			.getEvents(named.project)
			.filter((event) => this.isAbout(event, named.number));
	}

	// Whether the event creates or edits the thing of that number.
	isAbout(event: RecordedEvent, number: number): boolean {
		const reading = this.#kind.read(event);
		return reading !== undefined && numberOf(reading) === number;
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
function titledThingsIn(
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
