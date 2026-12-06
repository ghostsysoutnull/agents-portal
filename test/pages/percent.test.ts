import assert from "node:assert/strict";
import { test } from "node:test";
import { percentOf } from "../../src/pages/percent.ts";

test("a part is written as a percentage of the whole, rounded to the nearest", () => {
	assert.equal(percentOf(1, 3, 0), 33);
	assert.equal(percentOf(1, 3, 2), 33.33);
});

test("a half is rounded upward", () => {
	assert.equal(percentOf(1, 8, 0), 13);
});

test("a half that floating point holds a hair under is rounded upward, in whole percent", () => {
	assert.equal(percentOf(0.285, 1, 0), 29);
});

test("a half that floating point holds a hair under is rounded upward, to two decimals", () => {
	assert.equal(percentOf(2_010, 200_000, 2), 1.01);
});
