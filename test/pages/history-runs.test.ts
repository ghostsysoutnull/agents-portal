import assert from "node:assert/strict";
import { test } from "node:test";
import { HistorySection } from "../../src/pages/history-section.ts";
import type { HistoryEvent } from "../../src/pages/item-answer.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import {
	atMinute,
	created,
	event,
	findingRecorded,
	noon,
} from "./item-answers.ts";

const sessionTwo = { kind: "session", session: 2 } as const;

function historyOf(history: HistoryEvent[]): string {
	const section = new HistorySection(new TimeText("UTC", noon), "AP", "AP-1");
	return section.render(history).toString();
}

// Each row as its cells, with the markup inside them taken out.
function rowsOf(history: HistoryEvent[]): string[][] {
	return [...historyOf(history).matchAll(/<tr><td class="time">.*<\/tr>/g)].map(
		([row]) =>
			[...row.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, cell]) =>
				(cell ?? "").replace(/<[^>]*>/g, ""),
			),
	);
}

const SENTENCES_FOR_SEVERAL: ReadonlyArray<
	readonly [HistoryEvent, string, string]
> = [
	[event("note-added"), "added a note", "added 3 notes"],
	[findingRecorded(), "recorded a finding", "recorded 3 findings"],
	[event("finding-rejected"), "rejected a finding", "rejected 3 findings"],
	[event("finding-withdrawn"), "withdrew a finding", "withdrew 3 findings"],
];

for (const [line, one, several] of SENTENCES_FOR_SEVERAL) {
	test(`a run of "${one}" by one who is one row: "${several}", from the time of its first line until the time of its last`, () => {
		const rows = rowsOf([
			{ ...line, at: atMinute(1) },
			{ ...line, at: atMinute(2) },
			{ ...line, at: atMinute(3) },
		]);

		assert.deepEqual(rows, [
			["12:01:00", "session 1", `${several} until 12:03:00`],
		]);
	});
}

test("the until of a folded row is muted", () => {
	const history = historyOf([
		event("note-added", { at: atMinute(1) }),
		event("note-added", { at: atMinute(2) }),
	]);

	assert.match(
		history,
		/<td>added 2 notes <span class="muted">until <span class="time">12:02:00<\/span><\/span><\/td>/,
	);
});

test("a run whose clock times read the same has no until", () => {
	const rows = rowsOf([findingRecorded(), findingRecorded()]);

	assert.deepEqual(rows, [["12:00:00", "session 1", "recorded 2 findings"]]);
});

test("two runs parted by another line are two rows", () => {
	const rows = rowsOf([
		event("note-added"),
		event("note-added"),
		event("item-claimed"),
		event("note-added"),
		event("note-added"),
	]);

	assert.deepEqual(rows, [
		["12:00:00", "session 1", "added 2 notes"],
		["12:00:00", "session 1", "claimed"],
		["12:00:00", "session 1", "added 2 notes"],
	]);
});

test("the same sentence by two different whos is not folded", () => {
	const rows = rowsOf([
		event("note-added"),
		event("note-added", { actor: sessionTwo }),
	]);

	assert.deepEqual(rows, [
		["12:00:00", "session 1", "added a note"],
		["12:00:00", "session 2", "added a note"],
	]);
});

test("a sentence that is not of the four is never folded, however often it follows itself", () => {
	const rows = rowsOf([event("item-claimed"), event("item-claimed")]);

	assert.deepEqual(rows, [
		["12:00:00", "session 1", "claimed"],
		["12:00:00", "session 1", "claimed"],
	]);
});

test("different sentences of the four that follow one another are not folded together", () => {
	const rows = rowsOf([event("note-added"), findingRecorded()]);

	assert.deepEqual(rows, [
		["12:00:00", "session 1", "added a note"],
		["12:00:00", "session 1", "recorded a finding"],
	]);
});

test("the heading of History has no count", () => {
	const history = historyOf([
		created(),
		event("note-added"),
		event("note-added"),
	]);

	assert.match(
		history,
		/^<section class="panel"><h2>History<\/h2><div class="panel-body">\n/,
	);
});

test("the table of History is as wide as what it holds", () => {
	const history = historyOf([created()]);

	assert.match(history, /<table class="narrow">/);
});
