import assert from "node:assert/strict";
import { test } from "node:test";
import { selfUpdate } from "../../src/pages/self-update.ts";
import { runScript, scriptOf } from "./script-stand-ins.ts";

const script = selfUpdate(
	Temporal.Duration.from({ seconds: 5 }),
	Temporal.Duration.from({ seconds: 10 }),
).toString();

type Fold = { readonly id: string };
type Element = { setAttribute(name: string, value: string): void };
type KeepOpenFolds = (
	oldMain: { querySelectorAll(selector: string): readonly Fold[] },
	newPage: { getElementById(id: string): Element | null },
) => void;

// The script's own function, run here without a browser on stand-ins for the
// old <main> and the new page.
function keepOpenFolds(): KeepOpenFolds {
	const source = /function keepOpenFolds[\s\S]*?\n}\n/.exec(script)?.[0];
	assert.ok(source, "the script has keepOpenFolds");
	return new Function(`${source} return keepOpenFolds;`)();
}

// A new page with the folds of the ids given, each noting what it was given.
function newPageWith(ids: readonly string[]) {
	const opened: string[] = [];
	return {
		opened,
		getElementById: (id: string) =>
			ids.includes(id)
				? { setAttribute: (name: string) => opened.push(`${id} ${name}`) }
				: null,
	};
}

test("a fold open before the update is opened in the new page", () => {
	const oldMain = {
		querySelectorAll: () => [{ id: "finished-runs-of-session-7" }],
	};
	const newPage = newPageWith(["finished-runs-of-session-7"]);

	keepOpenFolds()(oldMain, newPage);

	assert.deepEqual(newPage.opened, ["finished-runs-of-session-7 open"]);
});

test("a fold open before the update that the new page lacks is let go", () => {
	const oldMain = {
		querySelectorAll: () => [{ id: "finished-runs-of-session-7" }],
	};
	const newPage = newPageWith([]);

	keepOpenFolds()(oldMain, newPage);

	assert.deepEqual(newPage.opened, []);
});

test("only the open folds with an id are carried over", () => {
	const selectors: string[] = [];
	const oldMain = {
		querySelectorAll: (selector: string) => {
			selectors.push(selector);
			return [];
		},
	};

	keepOpenFolds()(oldMain, newPageWith([]));

	assert.deepEqual(selectors, ["details[open][id]"]);
});

test("the folds are carried over before the new content is put in place", () => {
	assert.match(
		script,
		/keepOpenFolds\(main, page\);\s*showUpdate\(page\);\s*main\.replaceWith\(page\.querySelector\("main"\)\);/,
	);
});

// The parts of the head that the script touches, each noting what it is given.
function standInHead() {
	const classes: string[] = [];
	const noting = (name: string) => ({
		classList: { add: () => classes.push(name) },
	});
	const liveClock = { innerHTML: "15:17:11" };
	const downClock = { innerHTML: "" };
	const live = { hidden: false, querySelector: () => liveClock };
	const down = { hidden: true, querySelector: () => downClock };
	const parts: Record<string, unknown> = {
		".freshness.live .dot": noting("pulse"),
		".freshness.live .word": noting("filling"),
		".freshness.live": live,
		".freshness.down": down,
	};
	return {
		classes,
		live,
		down,
		downClock,
		querySelector: (selector: string) => parts[selector],
	};
}

type StandInHead = ReturnType<typeof standInHead>;

// The script's functions of the head, run on stand-ins for the page.
function headFunctions(reducedMotion: boolean) {
	const found = runScript(
		scriptOf(
			selfUpdate(
				Temporal.Duration.from({ seconds: 5 }),
				Temporal.Duration.from({ seconds: 10 }),
			),
		),
		{
			document: { addEventListener: () => undefined },
			matchMedia: () => ({ matches: reducedMotion }),
			setTimeout: () => undefined,
		},
		["showUpdate", "showNotAnswering"],
	);
	return {
		showUpdate: found.showUpdate as (main: StandInHead) => void,
		showNotAnswering: found.showNotAnswering as (main: StandInHead) => void,
	};
}

test("at each update the dot pulses and the word Live fills again", () => {
	const head = standInHead();

	headFunctions(false).showUpdate(head);

	assert.deepEqual(head.classes, ["pulse", "filling"]);
});

test("with the system's setting for less motion, neither the dot nor the word moves", () => {
	const head = standInHead();

	headFunctions(true).showUpdate(head);

	assert.deepEqual(head.classes, []);
});

test("the script has no notice at the top of the page for the portal that does not answer", () => {
	assert.doesNotMatch(script, /no-answer/);
});

test("when the portal does not answer, the head shows its red line with the time of the last update", () => {
	const head = standInHead();

	headFunctions(false).showNotAnswering(head);

	assert.deepEqual(
		[head.live.hidden, head.down.hidden, head.downClock.innerHTML],
		[true, false, "15:17:11"],
	);
});
