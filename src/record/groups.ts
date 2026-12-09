import {
	type Actor,
	type EventBody,
	type RecordedEvent,
	TITLE_AND_DESCRIPTION_FIELDS,
	type TitleAndDescription,
} from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { GroupArchivedError } from "./group-archived-error.ts";
import type { GroupField } from "./groupings.ts";
import type { Projects } from "./projects.ts";
import { valuesThatDiffer } from "./values-that-differ.ts";

// A group of a project with a number, a title and a description: a slice or
// an epic.
export type Group = { readonly number: number } & TitleAndDescription;

export type NewGroup = { readonly project: string } & TitleAndDescription;

// A group as a caller names it: by its project and its number, the number
// under the name of the key.
export type GroupNamedBy<Key extends string> = {
	readonly project: string;
} & {
	readonly [key in Key]: number;
};

export type GroupNamed = GroupNamedBy<"number">;

// Of a group's values, those the edit names.
export type GroupEdit = GroupNamed & Partial<TitleAndDescription>;

// What an event of a group recording says: a group created, the values of an
// edit, or a group archived or brought back.
export type GroupReading =
	| { readonly change: "created"; readonly group: Group }
	| {
			readonly change: "edited";
			readonly number: number;
			readonly values: Partial<TitleAndDescription>;
	  }
	| { readonly change: "archived" | "restored"; readonly number: number };

// A work item placed in a group of one field, moved from one, or taken out of
// one: the number placed in, absent when it is taken out, and the one left,
// absent when it was in none.
export type PlacingEnds = {
	readonly item: string;
	readonly into?: number;
	readonly from?: number;
};

// One field's way of recording a group: how its events and the placings of work items in
// it are written and read, the field it is of, and how a number its project
// has none of is refused.
export interface GroupRecording {
	readonly field: GroupField;
	createdEvent(number: number, values: TitleAndDescription): EventBody;
	editedEvent(number: number, values: Partial<TitleAndDescription>): EventBody;
	archivedEvent(number: number): EventBody;
	restoredEvent(number: number): EventBody;
	// Undefined for an event of any other kind.
	read(event: RecordedEvent): GroupReading | undefined;
	placedEvent(placing: PlacingEnds): EventBody;
	// Undefined for an event that is no placing in a group of the field.
	readPlacing(event: RecordedEvent): PlacingEnds | undefined;
	unknown(project: string, number: number | string): Error;
}

// The groups of one field, each numbered within its project from 1 in
// the order they were created.
export class Groups {
	readonly #log: EventLog;
	readonly #projects: Projects;
	readonly #recording: GroupRecording;

	constructor(log: EventLog, projects: Projects, recording: GroupRecording) {
		this.#log = log;
		this.#projects = projects;
		this.#recording = recording;
	}

	// Answers with the number because the caller has no other way to learn it.
	// The archived are counted, so that no number is used twice.
	create(newGroup: NewGroup, actor: Actor): number {
		const { project, title, description } = newGroup;
		const number = this.getAllWithArchived(project).length + 1;
		const created = this.#recording.createdEvent(number, {
			title,
			description,
		});
		this.#log.add({ project, actor, ...created });
		return number;
	}

	// Records only the values that differ from the ones the group has, and
	// nothing when none does.
	edit(edit: GroupEdit, actor: Actor): void {
		const { project, number, ...values } = edit;
		const differing = valuesThatDiffer(
			TITLE_AND_DESCRIPTION_FIELDS,
			this.get({ project, number }),
			values,
		);
		if (Object.keys(differing).length > 0) {
			const edited = this.#recording.editedEvent(number, differing);
			this.#log.add({ project, actor, ...edited });
		}
	}

	// Records nothing when the group is archived already.
	archive(named: GroupNamed, actor: Actor): void {
		if (!this.isArchived(named)) {
			const archived = this.#recording.archivedEvent(named.number);
			this.#log.add({ project: named.project, actor, ...archived });
		}
	}

	// Records nothing when the group is not archived.
	restore(named: GroupNamed, actor: Actor): void {
		if (this.isArchived(named)) {
			const restored = this.#recording.restoredEvent(named.number);
			this.#log.add({ project: named.project, actor, ...restored });
		}
	}

	// In the order of their numbers, without the archived.
	getAll(project: string): readonly Group[] {
		const { groups, archived } = this.#readAll(project);
		return groups.filter(({ number }) => !archived.has(number));
	}

	// In the order of their numbers.
	getAllWithArchived(project: string): readonly Group[] {
		return this.#readAll(project).groups;
	}

	// In the order of their numbers.
	getArchived(project: string): readonly Group[] {
		const { groups, archived } = this.#readAll(project);
		return groups.filter(({ number }) => archived.has(number));
	}

	// Refuses a group the project does not have.
	isArchived(named: GroupNamed): boolean {
		this.get(named);
		return archivedIn(this.#log.getEvents(named.project), this.#recording).has(
			named.number,
		);
	}

	// Every group of the project, the archived included, and the numbers of the
	// archived.
	#readAll(project: string): {
		readonly groups: readonly Group[];
		readonly archived: ReadonlySet<number>;
	} {
		this.#projects.get(project);
		const events = this.#log.getEvents(project);
		return {
			groups: groupsIn(events, this.#recording),
			archived: archivedIn(events, this.#recording),
		};
	}

	get(named: GroupNamed): Group {
		this.#projects.get(named.project);
		return getGroupIn(this.#log.getEvents(named.project), {
			named,
			recording: this.#recording,
		});
	}

	// Its creation, its edits, its archivings and bringings back, and the
	// placings that name it as the group placed in or the group left, oldest
	// first.
	getHistory(named: GroupNamed): readonly RecordedEvent[] {
		this.get(named);
		return this.#log
			.getEvents(named.project)
			.filter((event) => this.#isInHistory(event, named.number));
	}

	#isInHistory(event: RecordedEvent, number: number): boolean {
		const reading = this.#recording.read(event);
		const placing = this.#recording.readPlacing(event);
		const isAbout = reading !== undefined && numberOf(reading) === number;
		const isPlacing = placing?.into === number || placing?.from === number;
		return isAbout || isPlacing;
	}
}

// The group named as the events of its project tell it.
export function getGroupIn(
	events: readonly RecordedEvent[],
	{
		named,
		recording,
	}: { readonly named: GroupNamed; readonly recording: GroupRecording },
): Group {
	const group = groupsIn(events, recording).find(
		(candidate) => candidate.number === named.number,
	);
	if (!group) {
		throw recording.unknown(named.project, named.number);
	}
	return group;
}

// Refuses a group the project does not have, and one that is archived, since
// nothing is put into an archived group.
export function requireNotArchivedIn(
	events: readonly RecordedEvent[],
	{
		named,
		recording,
	}: { readonly named: GroupNamed; readonly recording: GroupRecording },
): void {
	getGroupIn(events, { named, recording });
	if (archivedIn(events, recording).has(named.number)) {
		throw new GroupArchivedError({
			field: recording.field,
			number: named.number,
		});
	}
}

// The numbers of the groups of the recording that are archived now.
function archivedIn(
	events: readonly RecordedEvent[],
	recording: GroupRecording,
): ReadonlySet<number> {
	const archived = new Set<number>();
	for (const event of events) {
		const reading = recording.read(event);
		if (reading?.change === "archived") {
			archived.add(reading.number);
		} else if (reading?.change === "restored") {
			archived.delete(reading.number);
		}
	}
	return archived;
}

// In the order of their numbers, which is the order they were created in, the
// archived included.
export function groupsIn(
	events: readonly RecordedEvent[],
	recording: GroupRecording,
): Group[] {
	const groups = new Map<number, Group>();
	for (const event of events) {
		const reading = recording.read(event);
		if (reading?.change === "created") {
			groups.set(reading.group.number, reading.group);
		} else if (reading?.change === "edited") {
			applyEdit(groups, reading);
		}
	}
	return [...groups.values()];
}

// The reading of an event that creates the group, without the event's other
// details.
export function creationReading(
	number: number,
	{ title, description }: TitleAndDescription,
): GroupReading {
	return { change: "created", group: { number, title, description } };
}

// The reading of an event that edits the group, with only the values it
// holds.
export function editReading(
	number: number,
	details: Partial<TitleAndDescription>,
): GroupReading {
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

function numberOf(reading: GroupReading): number {
	return reading.change === "created" ? reading.group.number : reading.number;
}

function applyEdit(
	groups: Map<number, Group>,
	{ number, values }: Extract<GroupReading, { change: "edited" }>,
): void {
	const edited = groups.get(number);
	if (edited) {
		groups.set(number, { ...edited, ...values });
	}
}
