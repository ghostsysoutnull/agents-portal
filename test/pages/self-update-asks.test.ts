import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { selfUpdate } from "../../src/pages/self-update.ts";
import {
	PendingCall,
	runScript,
	StandInTimers,
	scriptOf,
} from "./script-stand-ins.ts";

type ShowPage = () => Promise<void>;

// A page's stand-in for the self-update script: each ask waits for the
// test's answer, and what replaced <main> is noted.
class StandInPage {
	readonly asks: PendingCall<Response>[] = [];
	readonly shownMains: string[] = [];
	readonly #signals: (AbortSignal | null | undefined)[] = [];
	readonly timers = new StandInTimers();
	readonly down = { hidden: true, querySelector: () => ({ innerHTML: "" }) };

	showPageAsItIsNow(): ShowPage {
		return this.#run().showPageAsItIsNow as ShowPage;
	}

	// The script's chain of updates, which asks again after each ask ends.
	update(): ShowPage {
		return this.#run().update as ShowPage;
	}

	// Answers the ask with a body that never ends, until the ask is stopped.
	answerWithEndlessBody(index: number): void {
		const signal = this.#signals[index];
		this.asks[index]?.answer({
			status: 200,
			text: () =>
				new Promise<string>((_, reject) => {
					const stopped = () => reject(new Error("The ask was stopped"));
					if (signal?.aborted) {
						stopped();
					}
					signal?.addEventListener("abort", stopped);
				}),
		} as Response);
	}

	#run(): Record<string, unknown> {
		const main = {
			querySelectorAll: () => [],
			querySelector: (selector: string) =>
				selector === ".freshness.down"
					? this.down
					: { hidden: false, querySelector: () => ({ innerHTML: "" }) },
			replaceWith: (newMain: { text: string }) =>
				this.shownMains.push(newMain.text),
		};
		const script = runScript(
			scriptOf(
				selfUpdate(
					Temporal.Duration.from({ seconds: 5 }),
					Temporal.Duration.from({ seconds: 10 }),
				),
			),
			{
				fetch: (_address: string, init: RequestInit) => this.#ask(init),
				document: {
					addEventListener: () => undefined,
					querySelector: () => main,
				},
				matchMedia: () => ({ matches: true }),
				location: { href: "/projects/AP/activity" },
				DOMParser: StandInParser,
				setTimeout: this.timers.setTimeout,
				clearTimeout: this.timers.clearTimeout,
			},
			["showPageAsItIsNow", "update"],
		);
		this.timers.clearAll();
		return script;
	}

	#ask(init: RequestInit): Promise<Response> {
		this.#signals.push(init.signal);
		const ask = new PendingCall<Response>();
		init.signal?.addEventListener("abort", () =>
			ask.fail(new Error("The ask was stopped")),
		);
		this.asks.push(ask);
		return ask.promise;
	}
}

// A parsed page whose <main> is the text it was made from.
class StandInParser {
	parseFromString(text: string) {
		return { querySelector: () => ({ text }), getElementById: () => null };
	}
}

test("of two asks, the answer of the earlier that arrives after the later one's is not shown", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const earlier = showPageAsItIsNow();
	const later = showPageAsItIsNow();

	page.asks[1]?.answer(new Response("later"));
	await later;
	page.asks[0]?.answer(new Response("earlier"));
	await earlier;

	assert.deepEqual(page.shownMains, ["later"]);
});

test("of two asks, the answer of the later is shown when it arrives last", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const earlier = showPageAsItIsNow();
	const later = showPageAsItIsNow();

	page.asks[0]?.answer(new Response("earlier"));
	await earlier;
	page.asks[1]?.answer(new Response("later"));
	await later;

	assert.deepEqual(page.shownMains, ["later"]);
});

function failed(): Response {
	return new Response("", { status: 500 });
}

test("an earlier ask that fails after a later one was shown does not show the red line", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const earlier = showPageAsItIsNow();
	const later = showPageAsItIsNow();

	page.asks[1]?.answer(new Response("later"));
	await later;
	page.asks[0]?.answer(failed());
	await earlier;

	assert.equal(page.down.hidden, true);
});

test("the newest ask failing shows the red line", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const only = showPageAsItIsNow();

	page.asks[0]?.answer(failed());
	await only;

	assert.equal(page.down.hidden, false);
});

test("an earlier ask failing while the later is pending shows no red line, and the later failing does", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const earlier = showPageAsItIsNow();
	const later = showPageAsItIsNow();

	page.asks[0]?.answer(failed());
	await earlier;
	assert.equal(page.down.hidden, true);
	page.asks[1]?.answer(failed());
	await later;

	assert.equal(page.down.hidden, false);
});

const ASK_LIMIT_MS = 10_000;
const UPDATE_INTERVAL_MS = 5_000;

test("an ask that never answers shows the red line once its limit passes", async () => {
	const page = new StandInPage();
	const ask = page.showPageAsItIsNow()();

	page.timers.advance(ASK_LIMIT_MS - 1);
	await setImmediate();
	assert.equal(page.down.hidden, true);
	page.timers.advance(1);
	await ask;

	assert.equal(page.down.hidden, false);
});

test("an answer whose body never ends counts as failed once the limit passes", async () => {
	const page = new StandInPage();
	const ask = page.showPageAsItIsNow()();

	page.answerWithEndlessBody(0);
	page.timers.advance(ASK_LIMIT_MS);
	await ask;

	assert.equal(page.down.hidden, false);
	assert.deepEqual(page.shownMains, []);
});

test("an answer read in time clears the limit, so nothing fails later", async () => {
	const page = new StandInPage();
	const ask = page.showPageAsItIsNow()();

	page.asks[0]?.answer(new Response("page"));
	await ask;

	assert.equal(page.timers.pendingCount, 0);
});

test("an older ask that times out after a newer one was asked changes nothing", async () => {
	const page = new StandInPage();
	const showPageAsItIsNow = page.showPageAsItIsNow();
	const earlier = showPageAsItIsNow();
	page.timers.advance(ASK_LIMIT_MS - 1);
	const later = showPageAsItIsNow();

	page.timers.advance(1);
	await earlier;

	assert.equal(page.down.hidden, true);
	page.asks[1]?.answer(new Response("later"));
	await later;
	assert.deepEqual(page.shownMains, ["later"]);
});

test("the next ask comes 5 seconds after a timeout", async () => {
	const page = new StandInPage();
	const chain = page.update()();

	page.timers.advance(ASK_LIMIT_MS);
	await chain;
	page.timers.advance(UPDATE_INTERVAL_MS - 1);
	assert.equal(page.asks.length, 1);
	page.timers.advance(1);

	assert.equal(page.asks.length, 2);
});
