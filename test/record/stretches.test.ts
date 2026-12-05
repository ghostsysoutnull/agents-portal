import assert from "node:assert/strict";
import { test } from "node:test";
import { type Stretch, Stretches } from "../../src/record/stretches.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

// A stretch from one second after noon to another.
function seconds(from: number, to: number): Stretch {
	return { from: noon.add({ seconds: from }), to: noon.add({ seconds: to }) };
}

test("stretches that overlap are counted once", () => {
	const stretches = new Stretches([
		seconds(0, 3),
		seconds(2, 5),
		seconds(1, 2),
	]);

	assert.equal(stretches.lengthMs(), 5000);
});

test("a stretch that ends before it begins counts nothing", () => {
	const stretches = new Stretches([seconds(3, 1)]);

	assert.equal(stretches.lengthMs(), 0);
});

test("a length is rounded to whole milliseconds", () => {
	const stretches = new Stretches([
		{ from: noon, to: noon.add({ microseconds: 1600 }) },
	]);

	assert.equal(stretches.lengthMs(), 2);
});

test("stretches cut to several others keep each part inside them", () => {
	const stretches = new Stretches([seconds(0, 10)]);

	const cut = stretches.cutTo(new Stretches([seconds(1, 2), seconds(5, 8)]));

	assert.equal(cut.lengthMs(), 4000);
});

test("stretches cut to others they do not meet are empty", () => {
	const stretches = new Stretches([seconds(0, 2)]);

	const cut = stretches.cutTo(new Stretches([seconds(2, 4)]));

	assert.equal(cut.lengthMs(), 0);
});

test("stretches from a moment on keep only what comes after it", () => {
	const stretches = new Stretches([seconds(0, 2), seconds(4, 6)]);

	const later = stretches.startingAt(noon.add({ seconds: 5 }));

	assert.equal(later.lengthMs(), 1000);
});

test("stretches joined with others count a moment in both once", () => {
	const stretches = new Stretches([seconds(0, 3)]);

	const joined = stretches.joinedWith(new Stretches([seconds(2, 5)]));

	assert.equal(joined.lengthMs(), 5000);
});
