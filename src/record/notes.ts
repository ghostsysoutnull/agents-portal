import type { Actor, NewEvent, RecordedEvent } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { WorkItems } from "./work-items.ts";

export type Note = {
	readonly text: string;
	readonly actor: Actor;
	readonly at: Temporal.Instant;
};

export type NewNote = {
	readonly item: string;
	readonly text: string;
};

export class Notes {
	readonly #log: EventLog;
	readonly #workItems: WorkItems;

	constructor(log: EventLog, workItems: WorkItems) {
		this.#log = log;
		this.#workItems = workItems;
	}

	add(note: NewNote, actor: Actor): void {
		this.#workItems.get(note.item);
		this.#log.add(noteEvent(note, actor));
	}

	getAll(itemId: string): readonly Note[] {
		this.#workItems.get(itemId);
		const events = this.#log.getEvents(projectKeyOf(itemId));
		return notesByWorkItemIn(events).get(itemId) ?? [];
	}
}

// For a caller that reads the project's events itself, such as the search:
// the notes of each work item, oldest first.
export function notesByWorkItemIn(
	events: readonly RecordedEvent[],
): ReadonlyMap<string, readonly Note[]> {
	const notes = new Map<string, Note[]>();
	for (const event of events) {
		if (event.kind === "note-added") {
			const { item, text } = event.details;
			const note = { text, actor: event.actor, at: event.at };
			notes.set(item, [...(notes.get(item) ?? []), note]);
		}
	}
	return notes;
}

// For a caller that adds the event together with others, so that the shape of
// a note's event stays here.
export function noteEvent(note: NewNote, actor: Actor): NewEvent {
	return {
		project: projectKeyOf(note.item),
		actor,
		kind: "note-added",
		details: note,
	};
}
