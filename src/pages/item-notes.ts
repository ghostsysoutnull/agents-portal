import type { ActorAnswer, ItemAnswer, NoteAnswer } from "./item-answer.ts";
import { findFinish } from "./item-finish.ts";

// A work item's notes, with the closing note apart from those listed under
// Notes.
export type ItemNotes = {
	readonly closing?: NoteAnswer;
	readonly listed: readonly NoteAnswer[];
};

type WorkItemHistory = Pick<ItemAnswer, "item" | "history">;

export function itemNotesOf(
	answer: WorkItemHistory & Pick<ItemAnswer, "notes">,
): ItemNotes {
	const { notes } = answer;
	const closingIndex = closingNoteIndex(answer);
	if (closingIndex === undefined) {
		return { listed: notes };
	}
	return {
		closing: notes[closingIndex],
		listed: notes.filter((_note, index) => index !== closingIndex),
	};
}

// A finish records the closing note, then a defect's cause, then the finish.
// So the closing note is the note-added right before the finish, or before the
// cause, when the session that finished added it. The record cannot tell it
// from a note the session added just before finishing with none, and such a
// note says how the work ended too. Notes and their note-added events are in
// the same order.
function closingNoteIndex(answer: WorkItemHistory): number | undefined {
	const { history } = answer;
	const finish = findFinish(answer);
	if (finish === undefined) {
		return undefined;
	}
	let noteEventIndex = history.indexOf(finish) - 1;
	if (history[noteEventIndex]?.kind === "cause-recorded") {
		noteEventIndex -= 1;
	}
	const noteEvent = history[noteEventIndex];
	if (
		noteEvent?.kind !== "note-added" ||
		!isSameSession(noteEvent.actor, finish.actor)
	) {
		return undefined;
	}
	return history
		.slice(0, noteEventIndex)
		.filter((event) => event.kind === "note-added").length;
}

function isSameSession(one: ActorAnswer, other: ActorAnswer): boolean {
	return (
		one.kind === "session" &&
		other.kind === "session" &&
		one.session === other.session
	);
}
