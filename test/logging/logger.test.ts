import assert from "node:assert/strict";
import { test } from "node:test";
import { Logger } from "../../src/logging/logger.ts";

const noonUtc = Temporal.Instant.from("2026-12-04T12:00:00Z");

// A logger over a clock a test moves, with the lines it printed.
function loggerAt(timeZone: string) {
	const lines: string[] = [];
	const clock = { now: () => now };
	let now = noonUtc;
	const logger = new Logger({
		output: { print: (line) => lines.push(line) },
		clock,
		timeZone,
	});
	const moveBy = (milliseconds: number) => {
		now = now.add({ milliseconds });
	};
	return { logger, lines, moveBy };
}

test("a line starts with the clock time of the time zone given", () => {
	const { logger, lines } = loggerAt("Europe/Berlin");

	logger.log("POST /api/projects 200, 0 ms");

	assert.deepEqual(lines, ["13:00:00 POST /api/projects 200, 0 ms"]);
});

test("a line starts with the time the clock shows when it is written", () => {
	const { logger, lines, moveBy } = loggerAt("UTC");
	moveBy(61_500);

	logger.log("a line");

	assert.deepEqual(lines, ["12:01:01 a line"]);
});

test("a stopwatch reads how long passed on the clock since it started", () => {
	const { logger, moveBy } = loggerAt("UTC");
	const stopwatch = logger.startStopwatch();

	moveBy(7);

	assert.equal(stopwatch.elapsed(), "7 ms");
});

test("a stopwatch on a clock that stands still reads 0 ms", () => {
	const { logger } = loggerAt("UTC");

	const stopwatch = logger.startStopwatch();

	assert.equal(stopwatch.elapsed(), "0 ms");
});
