import assert from "node:assert/strict";
import { test } from "node:test";
import { selfUpdate } from "../../src/pages/self-update.ts";
import { PendingCall, runScript, scriptOf } from "./script-stand-ins.ts";

type ShowPage = () => Promise<void>;

// A page's stand-in for the self-update script: each ask waits for the
// test's answer, and what replaced <main> is noted.
class StandInPage {
	readonly asks: PendingCall<Response>[] = [];
	readonly shownMains: string[] = [];
	readonly down = { hidden: true, querySelector: () => ({ innerHTML: "" }) };

	showPageAsItIsNow(): ShowPage {
		const main = {
			querySelectorAll: () => [],
			querySelector: (selector: string) =>
				selector === ".freshness.down"
					? this.down
					: { hidden: false, querySelector: () => ({ innerHTML: "" }) },
			replaceWith: (newMain: { text: string }) =>
				this.shownMains.push(newMain.text),
		};
		const { showPageAsItIsNow } = runScript(
			scriptOf(selfUpdate(Temporal.Duration.from({ seconds: 5 }))),
			{
				fetch: () => this.#ask(),
				document: {
					addEventListener: () => undefined,
					querySelector: () => main,
				},
				matchMedia: () => ({ matches: true }),
				location: { href: "/projects/AP/activity" },
				DOMParser: StandInParser,
				setTimeout: () => undefined,
			},
			["showPageAsItIsNow"],
		);
		return showPageAsItIsNow as ShowPage;
	}

	#ask(): Promise<Response> {
		const ask = new PendingCall<Response>();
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
