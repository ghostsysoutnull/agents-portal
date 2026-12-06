import assert from "node:assert/strict";
import { test } from "node:test";
import { progressCell } from "../../src/pages/group-progress.ts";

function cellOf(done: number, notDone: number): string {
	return progressCell({ open: notDone, started: 0, done }).toString();
}

test("the share is the work items done times 100 over all, rounded down, with the count after the bar", () => {
	const cell = cellOf(6, 3);

	assert.match(cell, /<span class="pct">66%<\/span>/);
	assert.match(cell, /style="width:66%"/);
	assert.match(cell, /<span class="count-of">6 of 9<\/span>$/);
});

test("a share of 99.9 reads 99%, so that only all done reads 100%", () => {
	const cell = cellOf(999, 1);

	assert.match(cell, /<span class="pct">99%<\/span>/);
});

test("all done reads 100% and is full", () => {
	assert.match(cellOf(4, 0), /^<span class="meter full l4">.*100%/);
});

test("a slice with no work items reads no work items, with no bar", () => {
	assert.equal(cellOf(0, 0), '<span class="muted">no work items</span>');
});

const STEPS: ReadonlyArray<readonly [number, number, string]> = [
	[0, 100, "l1"],
	[33, 100, "l1"],
	[34, 100, "l2"],
	[66, 100, "l2"],
	[67, 100, "l3"],
	[99, 100, "l3"],
	[100, 100, "l4"],
];

for (const [done, total, step] of STEPS) {
	test(`a share of ${done}% is the step ${step} of the bar's green`, () => {
		const cell = cellOf(done, total - done);

		assert.match(cell, new RegExp(`^<span class="meter (full )?${step}">`));
	});
}
