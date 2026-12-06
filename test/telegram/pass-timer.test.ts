import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { Logger } from "../../src/logging/logger.ts";
import { PassTimer } from "../../src/telegram/pass-timer.ts";

// The timer, with a few milliseconds in place of the 5 seconds.

const WAIT = Temporal.Duration.from({ milliseconds: 5 });
const PASS_LENGTH_MS = 10;
// Long enough for several waits and passes.
const WATCH_MS = 150;

type Watched = {
	readonly timer: PassTimer;
	readonly loggedLines: string[];
	// When each pass started and ended, in milliseconds.
	readonly passes: { start: number; end?: number }[];
};

// A timer over a pass that takes some milliseconds, and throws on its first
// run when told to.
function watchedTimer(isFirstPassThrowing = false): Watched {
	const loggedLines: string[] = [];
	const passes: { start: number; end?: number }[] = [];
	const logger = new Logger({
		output: { print: (line) => loggedLines.push(line) },
		clock: { now: () => Temporal.Now.instant() },
		timeZone: "UTC",
	});
	const pass = async () => {
		const run = { start: performance.now() } as { start: number; end?: number };
		passes.push(run);
		await delay(PASS_LENGTH_MS);
		run.end = performance.now();
		if (isFirstPassThrowing && passes.length === 1) {
			throw new Error("The pass broke");
		}
	};
	return {
		timer: new PassTimer({ pass, wait: WAIT, logger }),
		loggedLines,
		passes,
	};
}

// Each pass starts after the one before it has ended.
function assertOneAtATime(passes: Watched["passes"]): void {
	assert.ok(passes.length >= 3, `only ${passes.length} passes ran`);
	for (const [index, run] of passes.slice(1).entries()) {
		const before = passes[index];
		assert.ok(before?.end !== undefined && run.start >= before.end);
	}
}

test("a pass runs again only after the pass before it has ended", async () => {
	const { timer, passes } = watchedTimer();

	timer.start();
	await delay(WATCH_MS);
	timer.stop();

	assertOneAtATime(passes);
});

test("starting the timer twice runs one chain of passes", async () => {
	const { timer, passes } = watchedTimer();

	timer.start();
	timer.start();
	await delay(WATCH_MS);
	timer.stop();

	assertOneAtATime(passes);
});

test("started again after a stop, while a pass runs, the next pass waits for it to end", async () => {
	const { timer, passes } = watchedTimer();
	timer.start();
	while (passes.length === 0) {
		await delay(1);
	}

	timer.stop();
	timer.start();
	await delay(WATCH_MS);
	timer.stop();

	assertOneAtATime(passes);
});

test("a pass that throws is logged, and the next one still comes", async () => {
	const { timer, passes, loggedLines } = watchedTimer(true);

	timer.start();
	await delay(WATCH_MS);
	timer.stop();

	assert.ok(passes.length >= 2, `only ${passes.length} passes ran`);
	assert.deepEqual(
		loggedLines.map((line) => line.replace(/^\S+ /, "")),
		["The pass for Telegram failed: The pass broke"],
	);
});

test("stopping the timer ends it", async () => {
	const { timer, passes } = watchedTimer();
	timer.start();
	await delay(WATCH_MS / 2);

	timer.stop();
	await delay(PASS_LENGTH_MS);
	const count = passes.length;
	await delay(WATCH_MS / 2);

	assert.equal(passes.length, count);
});

// Far less than the minute the timer of the process waits.
const PROCESS_END_MS = 20_000;

test("the timer does not keep the process alive", () => {
	const timerModule = import.meta.resolve("../../src/telegram/pass-timer.ts");
	const script = `
		const { PassTimer } = await import(${JSON.stringify(timerModule)});
		const logger = { log: () => {} };
		const wait = Temporal.Duration.from({ seconds: 60 });
		new PassTimer({ pass: async () => {}, wait, logger }).start();
	`;
	const started = performance.now();

	execFileSync(process.execPath, ["--input-type=module", "-e", script]);

	assert.ok(performance.now() - started < PROCESS_END_MS);
});
