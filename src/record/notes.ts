import type { Actor, NewEvent } from "./event.ts";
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
		return events.flatMap((event) =>
			event.kind === "note-added" && event.details.item === itemId
				? [{ text: event.details.text, actor: event.actor, at: event.at }]
				: [],
		);
	}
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
