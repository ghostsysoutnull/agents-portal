import assert from "node:assert/strict";
import { test } from "node:test";
import { compareTimes, isBefore } from "../../src/record/is-before.ts";
import { Silence } from "../../src/record/silence.ts";

// Two times are compared to the nanosecond.

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const oneNanosecond = { nanoseconds: 1 };
const justBeforeNoon = noon.subtract(oneNanosecond);
const justAfterNoon = noon.add(oneNanosecond);

test("a time one nanosecond earlier is before", () => {
	assert.equal(isBefore(justBeforeNoon, noon), true);
});

test("a time is not before itself", () => {
	assert.equal(isBefore(noon, Temporal.Instant.from(noon.toString())), false);
});

test("a time one nanosecond later is not before", () => {
	assert.equal(isBefore(justAfterNoon, noon), false);
});

test("comparing an earlier time with a later one gives -1", () => {
	assert.equal(compareTimes(justBeforeNoon, noon), -1);
});

test("comparing a time with the same time gives 0", () => {
	assert.equal(compareTimes(noon, Temporal.Instant.from(noon.toString())), 0);
});

test("comparing a later time with an earlier one gives 1", () => {
	assert.equal(compareTimes(justAfterNoon, noon), 1);
});

test("comparing gives what Temporal gives, for times years apart", () => {
	const longAgo = Temporal.Instant.from("1969-07-20T20:17:40Z");
	const farAhead = Temporal.Instant.from("2262-01-01T00:00:00Z");

	assert.equal(
		compareTimes(longAgo, farAhead),
		Temporal.Instant.compare(longAgo, farAhead),
	);
	assert.equal(
		compareTimes(farAhead, longAgo),
		Temporal.Instant.compare(farAhead, longAgo),
	);
});

test("times sort oldest first", () => {
	const sorted = [justAfterNoon, justBeforeNoon, noon].sort(compareTimes);

	assert.deepEqual(
		sorted.map((time) => time.toString()),
		[
			"2026-12-04T11:59:59.999999999Z",
			"2026-12-04T12:00:00Z",
			"2026-12-04T12:00:00.000000001Z",
		],
	);
});

test("a session silent for the limit less one nanosecond is not silent too long", () => {
	const silence = new Silence();
	const time = noon.add({ minutes: 30 }).subtract(oneNanosecond);

	assert.equal(silence.isSilentTooLong(noon, time), false);
});

test("a session silent for the limit to the nanosecond is silent too long", () => {
	const silence = new Silence();

	assert.equal(silence.isSilentTooLong(noon, noon.add({ minutes: 30 })), true);
});

test("a session silent for one nanosecond more than the limit is silent too long", () => {
	const silence = new Silence();
	const time = noon.add({ minutes: 30 }).add(oneNanosecond);

	assert.equal(silence.isSilentTooLong(noon, time), true);
});

test("a limit of its own is kept to the nanosecond too", () => {
	const silence = new Silence(Temporal.Duration.from({ minutes: 1 }));
	const atTheLimit = noon.add({ minutes: 1 });

	assert.equal(
		silence.isSilentTooLong(noon, atTheLimit.subtract(oneNanosecond)),
		false,
	);
	assert.equal(silence.isSilentTooLong(noon, atTheLimit), true);
});

test("a sign of life after the time asked about is not silence", () => {
	const silence = new Silence();

	assert.equal(silence.isSilentTooLong(noon, justBeforeNoon), false);
});

test("a session is found dead at its last sign of life plus the limit", () => {
	const silence = new Silence();

	assert.equal(silence.foundDeadAt(noon).toString(), "2026-12-04T12:30:00Z");
});
