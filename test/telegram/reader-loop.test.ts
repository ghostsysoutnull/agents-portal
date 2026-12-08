import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { Logger } from "../../src/logging/logger.ts";
import { ReaderLoop, type Rounds } from "../../src/telegram/reader-loop.ts";
import type { NextRound } from "../../src/telegram/telegram-reader.ts";

// The loop of the reader's rounds, with a few milliseconds in place of the 5
// seconds, over rounds that say what each test needs.

const WAIT = Temporal.Duration.from({ milliseconds: 20 });
// Long enough for several rounds and waits.
const WATCH_MS = 150;
// Far less than the wait.
const AT_ONCE_MS = 5;
// A wait far longer than any test: a round that waited would be the last.
const LONG_WAIT = Temporal.Duration.from({ seconds: 10 });

// What the rounds saw: when each started, and whether its signal was given.
type Watched = {
	readonly loop: ReaderLoop;
	readonly loggedLines: string[];
	readonly starts: number[];
	readonly signals: AbortSignal[];
};

// A loop over rounds that each end as the given one does.
function watchedLoop(
	round: (signal: AbortSignal) => Promise<NextRound>,
	wait = WAIT,
) {
	const loggedLines: string[] = [];
	const starts: number[] = [];
	const signals: AbortSignal[] = [];
	const rounds: Rounds = {
		round: (signal) => {
			starts.push(performance.now());
			signals.push(signal);
			return round(signal);
		},
	};
	const logger = new Logger({
		output: { print: (line) => loggedLines.push(line) },
		clock: { now: () => Temporal.Now.instant() },
		timeZone: "UTC",
	});
	const loop = new ReaderLoop({ reader: rounds, wait, logger });
	return { loop, loggedLines, starts, signals } satisfies Watched;
}

// A round held open until its signal is given, as a held getUpdates is.
function heldUntilStopped(signal: AbortSignal): Promise<NextRound> {
	return new Promise((resolve) =>
		signal.addEventListener("abort", () => resolve("after the wait")),
	);
}

async function watch(loop: ReaderLoop): Promise<void> {
	loop.start();
	await delay(WATCH_MS);
	loop.stop();
}

function gapsOf(starts: readonly number[]): number[] {
	return starts.slice(1).map((start, index) => start - (starts[index] ?? 0));
}

test("a round that waits is followed by the next one after the wait", async () => {
	const { loop, starts } = watchedLoop(async () => "after the wait");

	await watch(loop);

	assert.ok(starts.length >= 2, `only ${starts.length} rounds ran`);
	assert.ok(
		gapsOf(starts).every((gap) => gap >= WAIT.total("milliseconds") - 1),
	);
});

test("a round answered is followed by the next one at once", async () => {
	const { loop, starts } = watchedLoop(async () => {
		await delay(1);
		return "at once";
	}, LONG_WAIT);

	await watch(loop);

	assert.ok(starts.length >= 3, `only ${starts.length} rounds ran`);
});

test("a stop gives the held round its signal at once, and no round starts after it", async () => {
	const { loop, starts, signals } = watchedLoop(heldUntilStopped);
	loop.start();
	await delay(AT_ONCE_MS);

	loop.stop();
	await delay(WATCH_MS);

	assert.equal(starts.length, 1);
	assert.equal(signals[0]?.aborted, true);
});

test("a stop at the end of a round, before its wait, starts no round after it", async () => {
	const { loop, starts } = watchedLoop(async () => {
		loop.stop();
		return "after the wait";
	});

	loop.start();
	await delay(WATCH_MS);

	assert.equal(starts.length, 1);
});

test("started twice, it runs one loop", async () => {
	const { loop, starts } = watchedLoop(heldUntilStopped);

	loop.start();
	loop.start();
	await delay(AT_ONCE_MS);
	loop.stop();

	assert.equal(starts.length, 1);
});

test("started again after a stop, it runs anew with a signal of its own", async () => {
	const { loop, signals } = watchedLoop(heldUntilStopped);
	loop.start();
	await delay(AT_ONCE_MS);
	loop.stop();

	loop.start();
	await delay(AT_ONCE_MS);
	loop.stop();

	assert.equal(signals.length, 2);
	assert.notEqual(signals[0], signals[1]);
});

test("a round that throws is logged, and the next one comes after the wait", async () => {
	const { loop, loggedLines, starts } = watchedLoop(async () => {
		throw new Error("The record broke");
	});

	await watch(loop);

	assert.ok(starts.length >= 2);
	assert.match(
		loggedLines[0] ?? "",
		/^\d\d:\d\d:\d\d A round of reading from Telegram failed: The record broke$/,
	);
});
