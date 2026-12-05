import assert from "node:assert/strict";
import { test } from "node:test";
import {
	kindMark,
	sessionEndMark,
	sliceStateMark,
	statusMark,
} from "../../src/pages/marks.ts";

test("a mark is its word in a box of the colour of what it says", () => {
	const mark = kindMark("defect").toString();

	assert.equal(mark, '<span class="mark red">defect</span>');
});

test("each kind of work item has its colour: feature blue, defect red, task violet", () => {
	const marks = [kindMark("feature"), kindMark("defect"), kindMark("task")];

	assert.deepEqual(marks.map(String), [
		'<span class="mark blue">feature</span>',
		'<span class="mark red">defect</span>',
		'<span class="mark violet">task</span>',
	]);
});

test("each status has its colour: open grey, started amber, done green", () => {
	const marks = [statusMark("open"), statusMark("started"), statusMark("done")];

	assert.deepEqual(marks.map(String), [
		'<span class="mark grey">open</span>',
		'<span class="mark amber">started</span>',
		'<span class="mark green">done</span>',
	]);
});

test("each slice state reads in words, in its colour: open grey, under way blue, to be checked amber", () => {
	const marks = [
		sliceStateMark("open"),
		sliceStateMark("under-way"),
		sliceStateMark("to-be-checked"),
	];

	assert.deepEqual(marks.map(String), [
		'<span class="mark grey">open</span>',
		'<span class="mark blue">under way</span>',
		'<span class="mark amber">to be checked</span>',
	]);
});

test("how a session ended reads in words, in its colour: live green, handed off grey, found dead red", () => {
	const marks = [
		sessionEndMark("live"),
		sessionEndMark("ended"),
		sessionEndMark("dead"),
	];

	assert.deepEqual(marks.map(String), [
		'<span class="mark green">live</span>',
		'<span class="mark grey">handed off</span>',
		'<span class="mark red">found dead</span>',
	]);
});
