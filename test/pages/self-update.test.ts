import assert from "node:assert/strict";
import { test } from "node:test";
import { selfUpdate } from "../../src/pages/self-update.ts";

const script = selfUpdate(Temporal.Duration.from({ seconds: 5 })).toString();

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
		/keepOpenFolds\(main, page\);\s*main\.replaceWith\(page\.querySelector\("main"\)\);/,
	);
});
