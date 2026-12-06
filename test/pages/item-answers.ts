import type {
	ActorAnswer,
	HistoryEvent,
	ItemAnswer,
	NoteAnswer,
} from "../../src/pages/item-answer.ts";

// Answers of the work item address, made by hand for the tests of the Item
// page's parts.

export const noon = "2026-12-04T12:00:00Z";

export const sessionOne: ActorAnswer = { kind: "session", session: 1 };

// A task never claimed, with nothing else, as of noon; the fields given
// replace its own.
export function itemAnswer(fields: Partial<ItemAnswer>): ItemAnswer {
	return {
		asOf: noon,
		item: {
			id: "AP-1",
			kind: "task",
			title: "The first task",
			description: "",
			status: "open",
		},
		notes: [],
		findings: [],
		rework: { usage: [], workingMs: 0 },
		claims: [],
		history: [],
		defectsCaused: [],
		runs: [],
		time: { workingMs: 0, waitingMs: 0 },
		commits: [],
		...fields,
	};
}

// So many minutes after noon.
export function atMinute(minutes: number): string {
	return Temporal.Instant.from(noon).add({ minutes }).toString();
}

type EventFields = Partial<Pick<HistoryEvent, "at" | "actor">>;

// An event of AP-1 by session 1 at noon, unless told otherwise.
export function event(
	kind:
		| "item-claimed"
		| "item-finished"
		| "note-added"
		| "finding-rejected"
		| "finding-withdrawn",
	fields: EventFields = {},
): HistoryEvent {
	return {
		at: noon,
		actor: sessionOne,
		kind,
		details: { item: "AP-1" },
		...fields,
	};
}

export function created(fields: EventFields = {}): HistoryEvent {
	return {
		at: noon,
		actor: sessionOne,
		kind: "item-created",
		details: { item: "AP-1", kind: "task" },
		...fields,
	};
}

// A finding that counts against main.
export function findingRecorded(fields: EventFields = {}): HistoryEvent {
	return {
		at: noon,
		actor: sessionOne,
		kind: "finding-recorded",
		details: { item: "AP-1", countsAgainst: "main" },
		...fields,
	};
}

// AP-2 recorded as the cause of AP-1, a defect.
export function causeRecorded(fields: EventFields = {}): HistoryEvent {
	return {
		at: noon,
		actor: sessionOne,
		kind: "cause-recorded",
		details: { item: "AP-1", cause: "AP-2" },
		...fields,
	};
}

export function note(text: string, actor = sessionOne): NoteAnswer {
	return { at: noon, actor, text };
}
