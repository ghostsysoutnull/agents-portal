import assert from "node:assert/strict";
import { test } from "node:test";
import {
	groupStateMark,
	kindMark,
	sessionEndMark,
	statusMark,
	whoMark,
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
		groupStateMark("open"),
		groupStateMark("under-way"),
		groupStateMark("to-be-checked"),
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

test("each mark for who has its colour: main violet, developer blue, reviewer amber, tester green", () => {
	const marks = ["main", "developer", "reviewer", "tester"].map((name) =>
		whoMark(name),
	);

	assert.deepEqual(marks.map(String), [
		'<span class="mark violet">main</span>',
		'<span class="mark blue">developer</span>',
		'<span class="mark amber">reviewer</span>',
		'<span class="mark green">tester</span>',
	]);
});

test("any other name for who is grey, human and sub-agent included", () => {
	const marks = ["human", "sub-agent", "designer", "constructor"].map((name) =>
		whoMark(name),
	);

	assert.deepEqual(marks.map(String), [
		'<span class="mark grey">human</span>',
		'<span class="mark grey">sub-agent</span>',
		'<span class="mark grey">designer</span>',
		'<span class="mark grey">constructor</span>',
	]);
});

test("a mark for who may show a text under the pointer, escaped", () => {
	const mark = whoMark("reviewer", 'claude-opus-5-5, "medium"').toString();

	assert.equal(
		mark,
		'<span class="mark amber" title="claude-opus-5-5, &quot;medium&quot;">reviewer</span>',
	);
});

test("each epic state reads in words, in its colour: open grey, under way blue, all done green", () => {
	const marks = [
		groupStateMark("open"),
		groupStateMark("under-way"),
		groupStateMark("all-done"),
	];

	assert.deepEqual(marks.map(String), [
		'<span class="mark grey">open</span>',
		'<span class="mark blue">under way</span>',
		'<span class="mark green">all done</span>',
	]);
});
