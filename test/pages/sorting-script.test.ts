import assert from "node:assert/strict";
import { test } from "node:test";
import { sortingScript } from "../../src/pages/sorting-script.ts";
import { runScript, scriptOf } from "./script-stand-ins.ts";

class StandInCell {
	readonly dataset: Readonly<Record<string, string>>;

	// A number is given as data-sort, a word as data-sort-word.
	constructor(sort?: string | number) {
		if (sort === undefined) {
			this.dataset = {};
		} else {
			this.dataset =
				typeof sort === "number" ? { sort: String(sort) } : { sortWord: sort };
		}
	}
}

// A row of one cell, named so that a test can read the order of the rows.
class StandInRow {
	readonly name: string;
	readonly cells: readonly StandInCell[];
	readonly dataset: Readonly<Record<string, string>>;

	constructor(
		name: string,
		sorts: readonly (string | number | undefined)[],
		isBottom = false,
	) {
		this.name = name;
		this.cells = sorts.map((sort) => new StandInCell(sort));
		this.dataset = isBottom ? { bottom: "" } : {};
	}
}

class StandInTitle {
	readonly textContent: string;
	readonly classes = new Set<string>();
	title = "";
	arrowElement: { textContent: string } = { textContent: "" };
	readonly #listeners: (() => void)[] = [];

	constructor(textContent: string) {
		this.textContent = textContent;
	}

	get classList() {
		return {
			add: (name: string) => this.classes.add(name),
			toggle: (name: string, isOn: boolean) =>
				isOn ? this.classes.add(name) : this.classes.delete(name),
		};
	}

	append(arrow: { textContent: string }): void {
		this.arrowElement = arrow;
	}

	addEventListener(_name: string, listener: () => void): void {
		this.#listeners.push(listener);
	}

	click(): void {
		for (const listener of this.#listeners) {
			listener();
		}
	}
}

class StandInBody {
	rows: StandInRow[];

	constructor(rows: StandInRow[]) {
		this.rows = rows;
	}

	append(...rows: StandInRow[]): void {
		this.rows = rows;
	}
}

type Page = {
	readonly titles: readonly StandInTitle[];
	readonly body: StandInBody;
};

// The page of one table with the rows given, whose script has run when the
// page was loaded.
function loadedPage(titles: readonly string[], rows: StandInRow[]): Page {
	const standInTitles = titles.map((name) => new StandInTitle(name));
	const body = new StandInBody(rows);
	const table = {
		tBodies: [body],
		tHead: { rows: [{ cells: standInTitles }] },
	};
	const listeners: (() => void)[] = [];
	const document = {
		querySelectorAll: () => [table],
		createElement: () => ({ className: "", textContent: "" }),
		addEventListener: (_name: string, listener: () => void) =>
			listeners.push(listener),
	};
	runScript(scriptOf(sortingScript()), { document }, []);
	for (const listener of listeners) {
		listener();
	}
	return { titles: standInTitles, body };
}

function order(page: Page): string[] {
	return page.body.rows.map((row) => row.name);
}

test("a click on a title sorts from small to large, a second from large to small, a third back to the page's order", () => {
	const page = loadedPage(
		["Length"],
		[
			new StandInRow("b", [20]),
			new StandInRow("a", [3]),
			new StandInRow("c", [100]),
		],
	);
	const [title] = page.titles;

	title?.click();
	const ascending = order(page);
	title?.click();
	const descending = order(page);
	title?.click();
	const pageOrder = order(page);

	assert.deepEqual(ascending, ["a", "b", "c"]);
	assert.deepEqual(descending, ["c", "b", "a"]);
	assert.deepEqual(pageOrder, ["b", "a", "c"]);
});

test("a cell with no value goes last whichever way the column is sorted", () => {
	const page = loadedPage(
		["Length"],
		[
			new StandInRow("none", [undefined]),
			new StandInRow("big", [9]),
			new StandInRow("small", [1]),
		],
	);
	const [title] = page.titles;

	title?.click();
	const ascending = order(page);
	title?.click();
	const descending = order(page);

	assert.deepEqual(ascending, ["small", "big", "none"]);
	assert.deepEqual(descending, ["big", "small", "none"]);
});

test("a row marked for the bottom stays at the bottom", () => {
	const page = loadedPage(
		["Count"],
		[
			new StandInRow("total", [99], true),
			new StandInRow("two", [2]),
			new StandInRow("one", [1]),
		],
	);
	const [title] = page.titles;

	title?.click();
	const ascending = order(page);
	title?.click();
	const descending = order(page);

	assert.deepEqual(ascending, ["one", "two", "total"]);
	assert.deepEqual(descending, ["two", "one", "total"]);
});

test("words are sorted as words, and figures as numbers, not as text", () => {
	const words = loadedPage(
		["Kind"],
		[new StandInRow("task", ["task"]), new StandInRow("defect", ["defect"])],
	);
	const numbers = loadedPage(
		["Count"],
		[new StandInRow("ten", [10]), new StandInRow("nine", [9])],
	);

	words.titles[0]?.click();
	numbers.titles[0]?.click();

	assert.deepEqual(order(words), ["defect", "task"]);
	assert.deepEqual(order(numbers), ["nine", "ten"]);
});

test("a click on another title starts again from small to large", () => {
	const page = loadedPage(
		["First", "Second"],
		[new StandInRow("x", [1, 2]), new StandInRow("y", [2, 1])],
	);
	const [first, second] = page.titles;
	first?.click();
	first?.click();

	second?.click();

	assert.deepEqual(order(page), ["y", "x"]);
});

test("every title is marked as sortable with its name, and the marks follow the clicks", () => {
	const page = loadedPage(
		["First", "Second"],
		[new StandInRow("x", [1, 2]), new StandInRow("y", [2, 1])],
	);
	const [first, second] = page.titles;
	const marks = () =>
		[first, second].map((title) => title?.arrowElement.textContent);
	const atStart = marks();
	const titles = [first?.title, second?.title];

	first?.click();
	const ascending = { marks: marks(), isLit: first?.classes.has("sorted") };
	first?.click();
	const descending = marks();
	first?.click();
	const back = { marks: marks(), isLit: first?.classes.has("sorted") };

	assert.deepEqual(titles, ["Sort by First", "Sort by Second"]);
	assert.deepEqual(atStart, ["↕", "↕"]);
	assert.deepEqual(ascending, { marks: ["▲", "↕"], isLit: true });
	assert.deepEqual(descending, ["▼", "↕"]);
	assert.deepEqual(back, { marks: ["↕", "↕"], isLit: false });
});

test("a table of one row to sort gets no mark", () => {
	const page = loadedPage(["Length"], [new StandInRow("only", [1])]);

	assert.equal(page.titles[0]?.title, "");
});

test("a word of digits or of digits and an e is sorted as a word, not as a number", () => {
	const page = loadedPage(
		["Commit"],
		[
			new StandInRow("a", ["99"]),
			new StandInRow("b", ["1e2"]),
			new StandInRow("c", ["1234e56"]),
		],
	);

	page.titles[0]?.click();

	assert.deepEqual(order(page), ["c", "b", "a"]);
});

test("a column with no value in any row has no mark, no title and no click", () => {
	const page = loadedPage(
		["Found by", "Count"],
		[new StandInRow("x", [undefined, 2]), new StandInRow("y", [undefined, 1])],
	);
	const [foundBy] = page.titles;

	foundBy?.click();

	assert.deepEqual(order(page), ["x", "y"]);
	assert.equal(foundBy?.title, "");
	assert.equal(foundBy?.arrowElement.textContent, "");
	assert.equal(foundBy?.classes.has("sortable"), false);
});
