import type { Actor, RecordedEvent, TitleAndDescription } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { groupRecording } from "./group-recording.ts";
import type { GroupNamedBy } from "./groups.ts";
import { type Group, Groups, type NewGroup } from "./groups.ts";
import type { Projects } from "./projects.ts";
import { UnknownEpicError } from "./unknown-epic-error.ts";

export type Epic = Group;

export type NewEpic = NewGroup;

// An epic as a caller names it: by its project and its number.
export type EpicNamed = GroupNamedBy<"epic">;

// Of an epic's values, those the edit names.
export type EpicEdit = EpicNamed & Partial<TitleAndDescription>;

// The events of one epic alone.
export type EpicEvent = Extract<
	RecordedEvent,
	{
		kind: "epic-created" | "epic-edited" | "epic-archived" | "epic-restored";
	}
>;

export const EPIC_RECORDING = groupRecording(
	"epic",
	(project, epic) => new UnknownEpicError(project, epic),
);

// A project's epics, read in the order of their numbers: they have no order
// of their own.
export class Epics {
	readonly #epics: Groups;

	constructor(log: EventLog, projects: Projects) {
		this.#epics = new Groups(log, projects, EPIC_RECORDING);
	}

	// Answers with the number because the caller has no other way to learn it.
	create(newEpic: NewEpic, actor: Actor): number {
		return this.#epics.create(newEpic, actor);
	}

	edit({ epic, ...edit }: EpicEdit, actor: Actor): void {
		this.#epics.edit({ ...edit, number: epic }, actor);
	}

	// Records nothing when the epic is archived already. Whether it may be
	// archived is the archive's to judge.
	archive({ project, epic }: EpicNamed, actor: Actor): void {
		this.#epics.archive({ project, number: epic }, actor);
	}

	// Records nothing when the epic is not archived.
	restore({ project, epic }: EpicNamed, actor: Actor): void {
		this.#epics.restore({ project, number: epic }, actor);
	}

	// Without the archived.
	getAll(project: string): readonly Epic[] {
		return this.#epics.getAll(project);
	}

	// The archived among the others, in the order of their numbers.
	getAllWithArchived(project: string): readonly Epic[] {
		return this.#epics.getAllWithArchived(project);
	}

	getArchived(project: string): readonly Epic[] {
		return this.#epics.getArchived(project);
	}

	// The archived included.
	get({ project, epic }: EpicNamed): Epic {
		return this.#epics.get({ project, number: epic });
	}

	isArchived({ project, epic }: EpicNamed): boolean {
		return this.#epics.isArchived({ project, number: epic });
	}

	// Its creation, its edits, its archivings and bringings back, and the
	// placings that name it as the epic placed in or the epic left, oldest
	// first.
	getHistory({ project, epic }: EpicNamed): readonly RecordedEvent[] {
		return this.#epics.getHistory({ project, number: epic });
	}
}
