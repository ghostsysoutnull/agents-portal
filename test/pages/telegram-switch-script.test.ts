import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { telegramSwitchScript } from "../../src/pages/telegram-switch-script.ts";
import {
	PendingCall,
	runScript,
	StandInTimers,
	scriptOf,
} from "./script-stand-ins.ts";

const ADDRESS = "/api/projects/AP/telegram";

// An element's stand-in that answers to a selector as a browser does, for a
// selector of a tag and attribute names alone, such as "button[data-x]".
class StandInElement {
	disabled = false;
	readonly #tag: string;
	readonly #attributes: Readonly<Record<string, string>>;

	constructor(tag: string, attributes: Readonly<Record<string, string>>) {
		this.#tag = tag;
		this.#attributes = attributes;
	}

	get dataset(): Readonly<Record<string, string>> {
		return {
			telegramAddress: this.#attributes["data-telegram-address"] ?? "",
			telegramOn: this.#attributes["data-telegram-on"] ?? "",
		};
	}

	closest(selector: string): StandInElement | null {
		return this.matches(selector) ? this : null;
	}

	matches(selector: string): boolean {
		const [tag, ...attributes] = selector.split(/[[\]]+/).filter(Boolean);
		return (
			tag === this.#tag &&
			attributes.every((name) => Object.hasOwn(this.#attributes, name))
		);
	}
}

function switchButton(turnsOn: boolean): StandInElement {
	return new StandInElement("button", {
		"data-telegram-address": ADDRESS,
		"data-telegram-on": String(turnsOn),
	});
}

type Call = {
	readonly address: string;
	readonly init: RequestInit;
	readonly wasDisabled: boolean;
};

type TurnTelegram = (event: { target: StandInElement }) => Promise<void>;

// The script calls fetch before its first await, so a click's call is
// noted as soon as the click is made, without waiting for its end.

// A page's stand-in for the switch's script: its calls, each answered when
// the test chooses, the times it asked for the page, and the steps the
// script gave the self-update script for each new page.
class StandInPage {
	readonly calls: Call[] = [];
	readonly pendingCalls: PendingCall<Response>[] = [];
	readonly newPageSteps: ((page: object) => void)[] = [];
	readonly timers = new StandInTimers();
	pagesAskedFor = 0;
	readonly #turnTelegram: TurnTelegram;
	#clicked: StandInElement | undefined;

	constructor() {
		const { turnTelegram } = runScript(
			scriptOf(telegramSwitchScript(Temporal.Duration.from({ seconds: 20 }))),
			{
				fetch: (address: string, init: RequestInit) =>
					this.#call(address, init),
				showPageAsItIsNow: async () => {
					this.pagesAskedFor += 1;
				},
				newPageSteps: this.newPageSteps,
				setTimeout: this.timers.setTimeout,
				clearTimeout: this.timers.clearTimeout,
				document: { addEventListener: () => undefined },
			},
			["turnTelegram"],
		);
		this.#turnTelegram = turnTelegram as TurnTelegram;
	}

	click(target: StandInElement): Promise<void> {
		this.#clicked = target;
		return this.#turnTelegram({ target });
	}

	// The page an update brings in, with these buttons, as its steps leave it.
	bringIn(buttons: readonly StandInElement[]): void {
		const page = {
			querySelectorAll: (selector: string) =>
				buttons.filter((button) => button.matches(selector)),
		};
		for (const step of this.newPageSteps) {
			step(page);
		}
	}

	#call(address: string, init: RequestInit): Promise<Response> {
		this.calls.push({
			address,
			init,
			wasDisabled: this.#clicked?.disabled ?? false,
		});
		const call = new PendingCall<Response>();
		init.signal?.addEventListener("abort", () =>
			call.fail(new Error("The call was stopped")),
		);
		this.pendingCalls.push(call);
		return call.promise;
	}
}

function answered(status: number): Response {
	return new Response("{}", { status });
}

// A click whose call is answered with 200.
async function clickAnswered(
	page: StandInPage,
	target: StandInElement,
): Promise<void> {
	const click = page.click(target);
	page.pendingCalls.at(-1)?.answer(answered(200));
	await click;
}

for (const turnsOn of [true, false]) {
	test(`a click on a button that turns to ${turnsOn} sends one POST of on ${turnsOn} to its address`, async () => {
		const page = new StandInPage();

		await clickAnswered(page, switchButton(turnsOn));

		assert.deepEqual(
			page.calls.map(({ address, init: { signal, ...init } }) => ({
				address,
				init,
			})),
			[
				{
					address: ADDRESS,
					init: {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ on: turnsOn }),
					},
				},
			],
		);
	});
}

test("the button is disabled before the call", async () => {
	const page = new StandInPage();

	await clickAnswered(page, switchButton(true));

	assert.equal(page.calls[0]?.wasDisabled, true);
});

test("a second click on the button while the call is under way sends nothing", async () => {
	const page = new StandInPage();
	const button = switchButton(true);
	page.click(button);

	page.click(button);

	assert.equal(page.calls.length, 1);
});

test("a click on a button that replaced the first while the call is under way sends nothing", async () => {
	const page = new StandInPage();
	page.click(switchButton(true));

	page.click(switchButton(true));

	assert.equal(page.calls.length, 1);
});

test("a button an update brings in while the call is under way is disabled", () => {
	const page = new StandInPage();
	page.click(switchButton(true));
	const broughtIn = switchButton(true);

	page.bringIn([broughtIn]);

	assert.equal(broughtIn.disabled, true);
});

test("a button an update brings in after the call has ended is not disabled", async () => {
	const page = new StandInPage();
	await clickAnswered(page, switchButton(true));
	const broughtIn = switchButton(false);

	page.bringIn([broughtIn]);

	assert.equal(broughtIn.disabled, false);
});

test("after the call has ended, a click sends again", async () => {
	const page = new StandInPage();
	await clickAnswered(page, switchButton(true));

	await clickAnswered(page, switchButton(false));

	assert.equal(page.calls.length, 2);
});

const OTHER_TARGETS: ReadonlyArray<readonly [string, StandInElement]> = [
	["a button without the two attributes", new StandInElement("button", {})],
	[
		"a button with the address alone",
		new StandInElement("button", { "data-telegram-address": ADDRESS }),
	],
	[
		"a link with the two attributes",
		new StandInElement("a", {
			"data-telegram-address": ADDRESS,
			"data-telegram-on": "true",
		}),
	],
];

for (const [name, target] of OTHER_TARGETS) {
	test(`a click on ${name} sends nothing`, () => {
		const page = new StandInPage();

		page.click(target);

		assert.deepEqual([page.calls, page.pagesAskedFor], [[], 0]);
	});
}

const ENDINGS: ReadonlyArray<
	readonly [string, (call: PendingCall<Response>) => void]
> = [
	["an answer of 200", (call) => call.answer(answered(200))],
	["an answer of 409", (call) => call.answer(answered(409))],
	["a call that fails", (call) => call.fail(new TypeError("Failed to fetch"))],
];

for (const [name, end] of ENDINGS) {
	test(`after ${name}, the page is asked for again once`, async () => {
		const page = new StandInPage();
		const click = page.click(switchButton(true));

		const call = page.pendingCalls[0];
		assert.ok(call);
		end(call);
		await click;

		assert.equal(page.pagesAskedFor, 1);
	});
}

test("the script listens for clicks on the whole page", () => {
	assert.match(
		scriptOf(telegramSwitchScript(Temporal.Duration.from({ seconds: 20 }))),
		/document\.addEventListener\("click", turnTelegram\);/,
	);
});

const SWITCH_CALL_LIMIT_MS = 20_000;

test("a call with no answer after its limit of 20 seconds ends the turn: the page is asked for again and the switch can be used again", async () => {
	const page = new StandInPage();
	const click = page.click(switchButton(true));

	page.timers.advance(SWITCH_CALL_LIMIT_MS);
	await click;
	const nextClick = page.click(switchButton(false));

	assert.equal(page.pagesAskedFor, 1);
	assert.equal(page.calls.length, 2);
	page.pendingCalls[1]?.answer(answered(200));
	await nextClick;
});

test("a call is not stopped before its limit", async () => {
	const page = new StandInPage();
	const click = page.click(switchButton(true));

	page.timers.advance(SWITCH_CALL_LIMIT_MS - 1);
	await setImmediate();
	assert.equal(page.calls[0]?.init.signal?.aborted, false);
	assert.equal(page.pagesAskedFor, 0);
	page.pendingCalls[0]?.answer(answered(200));
	await click;

	assert.equal(page.pagesAskedFor, 1);
	assert.equal(page.timers.pendingCount, 0);
});
