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

	showPageAsItIsNow(): ShowPage {
		const main = {
			querySelectorAll: () => [],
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
