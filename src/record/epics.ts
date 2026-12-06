import type { Actor, RecordedEvent, TitleAndDescription } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Projects } from "./projects.ts";
import {
	creationReading,
	editReading,
	type NewTitledThing,
	presentAs,
	type TitledKind,
	type TitledThing,
	TitledThings,
} from "./titled-things.ts";
import { UnknownEpicError } from "./unknown-epic-error.ts";

export type Epic = TitledThing;

export type NewEpic = NewTitledThing;

// An epic as a caller names it: by its project and its number.
export type EpicNamed = {
	readonly project: string;
	readonly epic: number;
};

// Of an epic's values, those the edit names.
export type EpicEdit = EpicNamed & Partial<TitleAndDescription>;

// The events of one epic alone.
export type EpicEvent = Extract<
	RecordedEvent,
	{ kind: "epic-created" | "epic-edited" }
>;

export const EPIC_KIND: TitledKind = {
	createdEvent: (epic, values) => ({
		kind: "epic-created",
		details: { epic, ...values },
	}),
	editedEvent: (epic, values) => ({
		kind: "epic-edited",
		details: { epic, ...values },
	}),
	read(event) {
		if (event.kind === "epic-created") {
			return creationReading(event.details.epic, event.details);
		}
		if (event.kind === "epic-edited") {
			return editReading(event.details.epic, event.details);
		}
		return undefined;
	},
	placedEvent: ({ item, into, from }) => ({
		kind: "item-placed-in-epic",
		details: { item, ...presentAs("epic", into), ...presentAs("from", from) },
	}),
	readPlacing(event) {
		if (event.kind !== "item-placed-in-epic") {
			return undefined;
		}
		const { item, epic, from } = event.details;
		return { item, into: epic, from };
	},
	unknown: (project, epic) => new UnknownEpicError(project, epic),
};

// A project's epics, read in the order of their numbers: they have no order
// of their own.
export class Epics {
	readonly #epics: TitledThings;

	constructor(log: EventLog, projects: Projects) {
		this.#epics = new TitledThings(log, projects, EPIC_KIND);
	}

	// Answers with the number because the caller has no other way to learn it.
	create(newEpic: NewEpic, actor: Actor): number {
		return this.#epics.create(newEpic, actor);
	}

	edit({ epic, ...edit }: EpicEdit, actor: Actor): void {
		this.#epics.edit({ ...edit, number: epic }, actor);
	}

	getAll(project: string): readonly Epic[] {
		return this.#epics.getAll(project);
	}

	get({ project, epic }: EpicNamed): Epic {
		return this.#epics.get({ project, number: epic });
	}

	// Its creation, its edits and the placings that name it as the epic placed
	// in or the epic left, oldest first.
	getHistory({ project, epic }: EpicNamed): readonly RecordedEvent[] {
		return this.#epics.getHistory({ project, number: epic });
	}
}
