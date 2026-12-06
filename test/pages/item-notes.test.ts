import assert from "node:assert/strict";
import { test } from "node:test";
import type { HistoryEvent, NoteAnswer } from "../../src/pages/item-answer.ts";
import { itemNotesOf } from "../../src/pages/item-notes.ts";
import {
	causeRecorded,
	created,
	event,
	itemAnswer,
	note,
} from "./item-answers.ts";

const sessionTwo = { kind: "session", session: 2 } as const;

function doneItem(history: HistoryEvent[], notes: NoteAnswer[]) {
	const answer = itemAnswer({ history, notes });
	return itemNotesOf({
		...answer,
		item: { ...answer.item, status: "done" },
	});
}

test("the note added right before the finish, by the session that finished, is the closing note", () => {
	const notes = doneItem(
		[
			created(),
			event("item-claimed"),
			event("note-added"),
			event("item-finished"),
		],
		[note("It is done.")],
	);

	assert.deepEqual(notes, { closing: note("It is done."), listed: [] });
});

test("a defect's cause between the note and the finish is passed over", () => {
	const notes = doneItem(
		[created(), event("note-added"), causeRecorded(), event("item-finished")],
		[note("It is put right.")],
	);

	assert.deepEqual(notes.closing, note("It is put right."));
});

test("a finish with no note right before it has no closing note", () => {
	const notes = doneItem(
		[
			created(),
			event("note-added"),
			event("item-claimed"),
			event("item-finished"),
		],
		[note("Where it stands.")],
	);

	assert.deepEqual(notes, { listed: [note("Where it stands.")] });
});

test("a note of another session right before the finish is no closing note", () => {
	const notes = doneItem(
		[
			created(),
			event("note-added", { actor: sessionTwo }),
			event("item-finished"),
		],
		[note("Of another.", sessionTwo)],
	);

	assert.deepEqual(notes, { listed: [note("Of another.", sessionTwo)] });
});

test("a note of an API caller right before the finish is no closing note", () => {
	const apiCaller = { kind: "api" } as const;
	const notes = doneItem(
		[
			created(),
			event("note-added", { actor: apiCaller }),
			event("item-finished"),
		],
		[note("From outside.", apiCaller)],
	);

	assert.equal(notes.closing, undefined);
});

test("a note added after the finish is listed, and the closing note is not", () => {
	const notes = doneItem(
		[
			created(),
			event("note-added"),
			event("item-finished"),
			event("note-added"),
		],
		[note("Closing."), note("Afterwards.")],
	);

	assert.deepEqual(notes, {
		closing: note("Closing."),
		listed: [note("Afterwards.")],
	});
});

test("a work item that is not done has no closing note", () => {
	const notes = itemNotesOf(
		itemAnswer({
			history: [created(), event("note-added"), event("item-finished")],
			notes: [note("Not closing.")],
		}),
	);

	assert.deepEqual(notes, { listed: [note("Not closing.")] });
});

test("the closing note is the one of the notes that its event added", () => {
	const notes = doneItem(
		[
			created(),
			event("note-added"),
			event("item-claimed"),
			event("note-added"),
			event("item-finished"),
		],
		[note("First."), note("Second.")],
	);

	assert.deepEqual(notes, {
		closing: note("Second."),
		listed: [note("First.")],
	});
});
