import assert from "node:assert/strict";
import { test } from "node:test";
import { copyScript } from "../../src/pages/copy-script.ts";
import { runScript, StandInTimers, scriptOf } from "./script-stand-ins.ts";

const ORIGIN = "http://127.0.0.1:4271";

class StandInButton {
	readonly dataset: Record<string, string>;
	readonly classes: Set<string>;
	innerHTML: string;

	constructor(dataset: Record<string, string>, isMark = false) {
		this.dataset = dataset;
		this.classes = new Set(isMark ? ["copy", "icon"] : ["copy"]);
		this.innerHTML = isMark ? "<svg></svg>" : "Copy body";
	}

	set textContent(text: string) {
		this.innerHTML = text;
	}

	get classList() {
		return {
			contains: (name: string) => this.classes.has(name),
			add: (name: string) => this.classes.add(name),
			remove: (...names: string[]) => {
				for (const name of names) {
					this.classes.delete(name);
				}
			},
		};
	}

	closest(): StandInButton {
		return this;
	}
}

// A button beside an answer, under whose label stands the box with the
// given body after the status.
class StandInBoxButton extends StandInButton {
	readonly parentElement;

	constructor(body: string) {
		super({ copyBox: "" });
		const box = {
			querySelector: (selector: string) =>
				selector === ".copied-box" ? { textContent: body } : null,
		};
		this.parentElement = { nextElementSibling: box };
	}
}

// The clipboard, which takes a text or refuses it.
class StandInClipboard {
	readonly written: string[] = [];
	isRefusing = false;

	async writeText(text: string): Promise<void> {
		if (this.isRefusing) {
			throw new Error("refused");
		}
		this.written.push(text);
	}
}

// The page, whose text box copies what it holds when the browser lets it.
class StandInDocument {
	readonly copiedThroughBox: string[] = [];
	isBoxCopying = true;
	#listener: ((event: { target: StandInButton }) => Promise<void>) | undefined;
	readonly body = { append: () => undefined };
	#selected = "";

	addEventListener(
		_name: string,
		listener: (event: { target: StandInButton }) => Promise<void>,
	): void {
		this.#listener = listener;
	}

	createElement() {
		const box = {
			value: "",
			style: {},
			select: () => {
				this.#selected = box.value;
			},
			remove: () => undefined,
		};
		return box;
	}

	execCommand(): boolean {
		if (this.isBoxCopying) {
			this.copiedThroughBox.push(this.#selected);
		}
		return this.isBoxCopying;
	}

	async click(button: StandInButton): Promise<void> {
		await this.#listener?.({ target: button });
	}
}

function scriptScene() {
	const clipboard = new StandInClipboard();
	const document = new StandInDocument();
	const timers = new StandInTimers();
	const { copiedTextOf } = runScript(
		scriptOf(copyScript()),
		{
			document,
			navigator: { clipboard },
			location: { origin: ORIGIN },
			setTimeout: timers.setTimeout,
		},
		["copiedTextOf"],
	) as { copiedTextOf: (button: StandInButton) => string };
	return { clipboard, document, timers, copiedTextOf };
}

test("what is copied has where the portal answers, read in the browser, before the address inside it", () => {
	const { copiedTextOf } = scriptScene();

	const curl = new StandInButton({
		copyStart: "curl '",
		copyAddress: "/api/projects/AP/timeline?minutes=2",
		copyEnd: "'",
	});

	assert.equal(
		copiedTextOf(curl),
		`curl '${ORIGIN}/api/projects/AP/timeline?minutes=2'`,
	);
});

test("a text with no address inside it, such as a body, is copied as it is", () => {
	const { copiedTextOf } = scriptScene();

	const body = new StandInButton({ copyStart: '{\n  "session": 1\n}' });

	assert.equal(copiedTextOf(body), '{\n  "session": 1\n}');
});

test("the button beside an answer copies the body from the box under its label, without the status", () => {
	const { copiedTextOf } = scriptScene();

	const copy = new StandInBoxButton('{\n  "projects": []\n}');

	assert.equal(copiedTextOf(copy), '{\n  "projects": []\n}');
});

test("when the browser refuses the clipboard, the body of an answer is copied through a hidden text box", async () => {
	const { clipboard, document } = scriptScene();
	clipboard.isRefusing = true;

	await document.click(new StandInBoxButton("{}"));

	assert.deepEqual(document.copiedThroughBox, ["{}"]);
});

test("a button that copied reads Copied in green for a second and a half, then as before", async () => {
	const { clipboard, document, timers } = scriptScene();
	const button = new StandInButton({ copyStart: "{}" });

	await document.click(button);

	assert.deepEqual(clipboard.written, ["{}"]);
	assert.equal(button.innerHTML, "Copied");
	assert.ok(button.classes.has("copied"));
	timers.advance(1499);
	assert.equal(button.innerHTML, "Copied");
	timers.advance(1);
	assert.equal(button.innerHTML, "Copy body");
	assert.ok(!button.classes.has("copied"));
});

test("a mark that copied shows a tick", async () => {
	const { clipboard, document } = scriptScene();
	const mark = new StandInButton({ copyAddress: "/api/projects/AP" }, true);

	await document.click(mark);

	assert.deepEqual(clipboard.written, [`${ORIGIN}/api/projects/AP`]);
	assert.equal(mark.innerHTML, "✓");
});

test("when the browser refuses the clipboard, the text is copied through a hidden text box", async () => {
	const { clipboard, document } = scriptScene();
	clipboard.isRefusing = true;
	const button = new StandInButton({ copyStart: "{}" });

	await document.click(button);

	assert.deepEqual(document.copiedThroughBox, ["{}"]);
	assert.equal(button.innerHTML, "Copied");
});

test("when the browser refuses both ways, the button reads Not copied in red, and a mark shows a cross", async () => {
	const { clipboard, document } = scriptScene();
	clipboard.isRefusing = true;
	document.isBoxCopying = false;
	const button = new StandInButton({ copyStart: "{}" });
	const mark = new StandInButton({ copyAddress: "/api" }, true);

	await document.click(button);
	await document.click(mark);

	assert.equal(button.innerHTML, "Not copied");
	assert.ok(button.classes.has("failed"));
	assert.equal(mark.innerHTML, "✗");
});

test("a click while the button says what it did copies nothing more", async () => {
	const { clipboard, document } = scriptScene();
	const button = new StandInButton({ copyStart: "{}" });

	await document.click(button);
	await document.click(button);

	assert.deepEqual(clipboard.written, ["{}"]);
	assert.equal(button.innerHTML, "Copied");
});
