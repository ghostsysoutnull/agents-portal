import assert from "node:assert/strict";
import { test } from "node:test";
import {
	WORKTREE_CALL_WAIT,
	worktreeChangesScript,
} from "../../src/pages/worktree-changes-script.ts";
import {
	PendingCall,
	runScript,
	StandInTimers,
	scriptOf,
} from "./script-stand-ins.ts";

const SAID_KEY = "worktrees-said:AP";
const MAKE_ADDRESS = "/api/projects/AP/worktrees";
const BRING_ADDRESS = "/api/projects/AP/worktrees/ui/bring-up-to-date";
const REMOVE_ADDRESS = "/api/projects/AP/worktrees/ui/remove";
const WORKING_LINE = "Working, this can take a minute";
const NO_ANSWER_LINE =
	"The portal has not answered. Reload to see how it stands.";

// An element's stand-in that answers to the selectors the script uses: a
// tag, an attribute in brackets and a class, each left out or not, and
// several of them with commas.
class StandInElement {
	readonly tag: string;
	readonly attributes: Readonly<Record<string, string>>;
	readonly children: StandInElement[] = [];
	parent: StandInElement | undefined;
	disabled: boolean;
	textContent = "";
	className = "";
	value = "";
	isOpen = false;

	constructor(
		tag: string,
		attributes: Readonly<Record<string, string>> = {},
		children: readonly StandInElement[] = [],
	) {
		this.tag = tag;
		this.attributes = attributes;
		this.disabled = Object.hasOwn(attributes, "disabled");
		for (const child of children) {
			this.append(child);
		}
	}

	get dataset(): Readonly<Record<string, string>> {
		return Object.fromEntries(
			Object.entries(this.attributes)
				.filter(([name]) => name.startsWith("data-"))
				.map(([name, value]) => [
					name
						.slice("data-".length)
						.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
					value,
				]),
		);
	}

	append(child: StandInElement): void {
		child.parent = this;
		this.children.push(child);
	}

	closest(selector: string): StandInElement | null {
		for (let at: StandInElement | undefined = this; at; at = at.parent) {
			if (at.matches(selector)) {
				return at;
			}
		}
		return null;
	}

	querySelector(selector: string): StandInElement | null {
		return this.querySelectorAll(selector)[0] ?? null;
	}

	querySelectorAll(selector: string): StandInElement[] {
		return this.children.flatMap((child) => [
			...(child.matches(selector) ? [child] : []),
			...child.querySelectorAll(selector),
		]);
	}

	matches(selector: string): boolean {
		return selector.split(",").some((one) => this.#matchesOne(one.trim()));
	}

	showModal(): void {
		this.isOpen = true;
	}

	close(): void {
		this.isOpen = false;
	}

	// The lines the script added here: each as its class and its text.
	linesAdded(): string[] {
		return this.children
			.filter(({ className }) => className !== "")
			.map(({ className, textContent }) => `${className}: ${textContent}`);
	}

	#matchesOne(selector: string): boolean {
		const [, tag, attribute, className] =
			/^([a-z]*)(?:\[([a-z-]+)\])?(?:\.([a-z-]+))?$/.exec(selector) ?? [];
		return (
			(!tag || tag === this.tag) &&
			(!attribute || Object.hasOwn(this.attributes, attribute)) &&
			(!className || this.className.split(" ").includes(className))
		);
	}
}

function element(
	tag: string,
	attributes: Readonly<Record<string, string>> = {},
	children: readonly StandInElement[] = [],
): StandInElement {
	return new StandInElement(tag, attributes, children);
}

// The parts of the Worktrees page the script acts on: the place above the
// table, the row of ui with its buttons and its box, and the panel that
// makes a worktree.
function pageParts(greyed: { readonly make?: boolean } = {}) {
	const nameBox = element("input", { id: "wt-name" });
	const makeButton = element("button", {
		"data-wt-action": "make",
		"data-wt-address": MAKE_ADDRESS,
		...(greyed.make ? { disabled: "" } : {}),
	});
	const form = element("form", {}, [nameBox, makeButton]);
	const makePlace = element("div", { "data-wt-place": "make" }, [form]);
	const bring = element("button", {
		"data-wt-action": "bring-up-to-date",
		"data-wt-address": BRING_ADDRESS,
	});
	const removeIt = element("button", {
		"data-wt-action": "remove",
		"data-wt-address": REMOVE_ADDRESS,
	});
	const keepIt = element("button", { "data-wt-closes": "" });
	const box = element("dialog", {}, [removeIt, keepIt]);
	const opener = element("button", { "data-wt-opens": "" });
	const row = element("td", { "data-wt-place": "row:ui" }, [
		bring,
		opener,
		box,
	]);
	const said = element("div", { id: "wt-said" });
	const main = element("main", {}, [said, row, makePlace]);
	return {
		main,
		said,
		row,
		makePlace,
		form,
		nameBox,
		makeButton,
		bring,
		opener,
		box,
		removeIt,
		keepIt,
	};
}

type PageParts = ReturnType<typeof pageParts>;

type Call = { readonly address: string; readonly init: RequestInit };

type Listener = (event: object) => Promise<void> | undefined;

// The browser's stand-in for the script: the page's parts, its calls, each
// answered when the test chooses, the tab's storage, the reloads, and the
// timers, moved by the test.
class StandInBrowser {
	readonly parts: PageParts;
	readonly calls: Call[] = [];
	readonly pendingCalls: PendingCall<Response>[] = [];
	readonly storage: Map<string, string>;
	readonly timers = new StandInTimers();
	reloads = 0;
	readonly #listeners = new Map<string, Listener>();

	constructor(parts = pageParts(), storage = new Map<string, string>()) {
		this.parts = parts;
		this.storage = storage;
		runScript(scriptOf(worktreeChangesScript("AP")), this.#standIns(), []);
	}

	click(target: StandInElement): Promise<void> | undefined {
		return this.#listeners.get("click")?.({ target });
	}

	// Enter in the form; answers whether the browser's own submit was stopped.
	submit(form = this.parts.form): boolean {
		let isStopped = false;
		this.#listeners.get("submit")?.({
			target: form,
			preventDefault: () => {
				isStopped = true;
			},
		});
		return isStopped;
	}

	answerLast(status: number, body: unknown): void {
		this.pendingCalls
			.at(-1)
			?.answer(new Response(JSON.stringify(body), { status }));
	}

	kept(): unknown {
		const kept = this.storage.get(SAID_KEY);
		return kept === undefined ? undefined : JSON.parse(kept);
	}

	#standIns(): Record<string, unknown> {
		const { main } = this.parts;
		return {
			document: {
				getElementById: (id: string) =>
					main
						.querySelectorAll("")
						.find(({ attributes }) => attributes.id === id) ?? null,
				querySelectorAll: (selector: string) => main.querySelectorAll(selector),
				createElement: (tag: string) => element(tag),
				addEventListener: (kind: string, listener: Listener) =>
					this.#listeners.set(kind, listener),
			},
			sessionStorage: {
				getItem: (key: string) => this.storage.get(key) ?? null,
				setItem: (key: string, value: string) => this.storage.set(key, value),
				removeItem: (key: string) => this.storage.delete(key),
			},
			location: { reload: () => (this.reloads += 1) },
			fetch: (address: string, init: RequestInit) => this.#call(address, init),
			setTimeout: this.timers.setTimeout,
			clearTimeout: this.timers.clearTimeout,
		};
	}

	#call(address: string, init: RequestInit): Promise<Response> {
		this.calls.push({ address, init });
		const call = new PendingCall<Response>();
		init.signal?.addEventListener("abort", () =>
			call.fail(new Error("The call was stopped")),
		);
		this.pendingCalls.push(call);
		return call.promise;
	}
}

function bodyOf({ init }: Call): unknown {
	return JSON.parse(String(init.body));
}

// --- A click --------------------------------------------------------------

test("Bring up to date calls its address with where as page, as JSON", async () => {
	const browser = new StandInBrowser();

	const click = browser.click(browser.parts.bring);

	const [call] = browser.calls;
	assert.deepEqual(
		[
			call?.address,
			call?.init.method,
			call?.init.headers,
			call && bodyOf(call),
		],
		[
			BRING_ADDRESS,
			"POST",
			{ "Content-Type": "application/json" },
			{ where: "page" },
		],
	);
	browser.answerLast(409, { refusal: "x" });
	await click;
});

test("while the call is under way its row says it is working, and every button and the box for the name are greyed", async () => {
	const browser = new StandInBrowser();

	const click = browser.click(browser.parts.bring);

	const { main, row } = browser.parts;
	assert.deepEqual(row.linesAdded(), [`why small muted: ${WORKING_LINE}`]);
	assert.ok(
		main.querySelectorAll("button, input").every(({ disabled }) => disabled),
	);
	browser.answerLast(409, { refusal: "x" });
	await click;
});

test("Make it calls the project's worktrees with the name typed, and its panel says it is working", async () => {
	const browser = new StandInBrowser();
	browser.parts.nameBox.value = "telegram-menu";

	const click = browser.click(browser.parts.makeButton);

	const [call] = browser.calls;
	assert.deepEqual(
		[call?.address, call && bodyOf(call)],
		[MAKE_ADDRESS, { name: "telegram-menu", where: "page" }],
	);
	assert.deepEqual(browser.parts.makePlace.linesAdded(), [
		`why small muted: ${WORKING_LINE}`,
	]);
	browser.answerLast(409, { refusal: "x" });
	await click;
});

test("Remove opens its box, and Keep it closes it, calling nothing", () => {
	const browser = new StandInBrowser();
	const { opener, keepIt, box } = browser.parts;

	browser.click(opener);
	const wasOpen = box.isOpen;
	browser.click(keepIt);

	assert.deepEqual(
		[wasOpen, box.isOpen, browser.calls.length],
		[true, false, 0],
	);
});

test("Remove it closes the box and calls the removal, and the row says it is working", async () => {
	const browser = new StandInBrowser();
	const { opener, removeIt, box, row } = browser.parts;
	browser.click(opener);

	const click = browser.click(removeIt);

	assert.deepEqual(
		[box.isOpen, browser.calls[0]?.address, row.linesAdded()],
		[false, REMOVE_ADDRESS, [`why small muted: ${WORKING_LINE}`]],
	);
	browser.answerLast(409, { refusal: "x" });
	await click;
});

test("a greyed button calls nothing", () => {
	const browser = new StandInBrowser(pageParts({ make: true }));

	browser.click(browser.parts.makeButton);

	assert.equal(browser.calls.length, 0);
});

test("Enter in the box for the name makes the worktree, and the browser's own submit is stopped", async () => {
	const browser = new StandInBrowser();
	browser.parts.nameBox.value = "ui";

	const isStopped = browser.submit();

	assert.deepEqual(
		[isStopped, browser.calls[0]?.address],
		[true, MAKE_ADDRESS],
	);
});

test("Enter with Make it greyed makes nothing", () => {
	const browser = new StandInBrowser(pageParts({ make: true }));

	browser.submit();

	assert.equal(browser.calls.length, 0);
});

test("another form is left to the browser", () => {
	const browser = new StandInBrowser();
	const search = element("form", {}, [element("input")]);

	const isStopped = browser.submit(search);

	assert.deepEqual([isStopped, browser.calls.length], [false, 0]);
});

// --- What is kept for after the reload --------------------------------------

const UI = {
	name: "ui",
	startCommand: "cd /home/me/agents-portal-ui && claude",
};

for (const { what, button, answer, line } of [
	{
		what: "a making",
		button: "makeButton",
		answer: { worktree: UI, steps: "none" },
		line: "Made the worktree ui. Start a session there with:",
	},
	{
		what: "a making with no start command",
		button: "makeButton",
		answer: { worktree: { name: "ui" }, steps: "none" },
		line: "Made the worktree ui.",
	},
	{
		what: "a bringing up to date",
		button: "bring",
		answer: { worktree: UI, steps: "ran", from: "0123abc", to: "dee4f47" },
		line: "Brought the worktree ui up to date, from 0123abc to dee4f47.",
	},
	{
		what: "a bringing up to date that moved nothing",
		button: "bring",
		answer: { worktree: UI, steps: "ran", from: "dee4f47", to: "dee4f47" },
		line: "The worktree ui was up to date already, at dee4f47.",
	},
	{
		what: "a removal",
		button: "removeIt",
		answer: { removed: { name: "ui", branch: "ui", head: "dee4f47" } },
		line: "Removed the worktree ui and its branch ui.",
	},
] as const) {
	test(`after a 200 for ${what}, the page keeps "${line}" and loads again`, async () => {
		const browser = new StandInBrowser();

		const click = browser.click(browser.parts[button]);
		browser.answerLast(200, answer);
		await click;

		const kept = browser.kept() as { done: { line: string } };
		assert.deepEqual([kept.done.line, browser.reloads], [line, 1]);
	});
}

test("after a making the page keeps its start command; after the others, none", async () => {
	const making = new StandInBrowser();
	const bringing = new StandInBrowser();

	const clicks = [
		making.click(making.parts.makeButton),
		bringing.click(bringing.parts.bring),
	];
	making.answerLast(200, { worktree: UI, steps: "none" });
	bringing.answerLast(200, { worktree: UI, steps: "none", from: "a", to: "b" });
	await Promise.all(clicks);

	assert.deepEqual(
		[making, bringing].map(
			(browser) =>
				(browser.kept() as { done: { command?: string } }).done.command,
		),
		[UI.startCommand, undefined],
	);
});

test("after a 200 the page keeps the warning, and steps that failed with their last lines as written", async () => {
	const browser = new StandInBrowser();
	const stepsOutput = "npm ci\n  npm ERR! it failed\n";

	const click = browser.click(browser.parts.bring);
	browser.answerLast(200, {
		worktree: UI,
		steps: "failed",
		stepsOutput,
		warning: "This worktree has no registration of the portal.",
		from: "a",
		to: "b",
	});
	await click;

	assert.deepEqual(browser.kept(), {
		done: {
			line: "Brought the worktree ui up to date, from a to b.",
			warning: "This worktree has no registration of the portal.",
			stepsFailed: true,
			stepsOutput,
		},
	});
});

test("after a refusal the page keeps its line with the place of the button clicked, and loads again", async () => {
	const browser = new StandInBrowser();

	const click = browser.click(browser.parts.bring);
	browser.answerLast(409, { refusal: "1 file there is not committed." });
	await click;

	assert.deepEqual(
		[browser.kept(), browser.reloads],
		[{ refusal: "1 file there is not committed.", place: "row:ui" }, 1],
	);
});

test("a call with no answer after the page's 16 minutes says the portal has not answered, keeps nothing and does not load again", async () => {
	const browser = new StandInBrowser();
	const waitMs = WORKTREE_CALL_WAIT.total("milliseconds");

	const click = browser.click(browser.parts.bring);
	browser.timers.advance(waitMs - 1);
	const wasAborted = browser.calls[0]?.init.signal?.aborted;
	browser.timers.advance(1);
	await click;

	assert.deepEqual(
		[
			wasAborted,
			browser.parts.row.linesAdded(),
			browser.kept(),
			browser.reloads,
		],
		[false, [`why small amber: ${NO_ANSWER_LINE}`], undefined, 0],
	);
});

test("a call the browser gives up on, and an answer that is no refusal, say the portal has not answered", async () => {
	const givenUp = new StandInBrowser();
	const broken = new StandInBrowser();

	const clicks = [
		givenUp.click(givenUp.parts.bring),
		broken.click(broken.parts.bring),
	];
	givenUp.pendingCalls[0]?.fail(new TypeError("NetworkError"));
	broken.pendingCalls[0]?.answer(
		new Response("Internal Server Error", { status: 500 }),
	);
	await Promise.all(clicks);

	assert.deepEqual(
		[givenUp, broken].map(({ parts, reloads }) => [
			parts.row.linesAdded(),
			reloads,
		]),
		[
			[[`why small amber: ${NO_ANSWER_LINE}`], 0],
			[[`why small amber: ${NO_ANSWER_LINE}`], 0],
		],
	);
});

// --- What is said once after the reload ---------------------------------------

function keptStorage(kept: object): Map<string, string> {
	return new Map([[SAID_KEY, JSON.stringify(kept)]]);
}

// What the place above the table says: each part as its tag, its class and
// its text, and the parts in it.
function saidOf(said: StandInElement): string[] {
	return said.children.map(({ tag, className, textContent, children }) =>
		[
			`${tag}.${className}: ${textContent}`,
			...children.map((part) => `${part.tag}: ${part.textContent}`),
		].join(" "),
	);
}

test("what was done is said above the table, with the start command, the warning and the steps' lines, and then forgotten", () => {
	const storage = keptStorage({
		done: {
			line: "Made the worktree ui. Start a session there with:",
			command: UI.startCommand,
			warning: "This worktree has no registration of the portal.",
			stepsFailed: true,
			stepsOutput: "npm ci\nnpm ERR! it failed",
		},
	});

	const browser = new StandInBrowser(pageParts(), storage);

	assert.deepEqual(saidOf(browser.parts.said), [
		"p.green: Made the worktree ui. Start a session there with:",
		`p.:  code: ${UI.startCommand}`,
		"p.amber: This worktree has no registration of the portal.",
		"p.amber: Its steps failed:",
		"pre.steps: npm ci\nnpm ERR! it failed",
	]);
	assert.equal(storage.has(SAID_KEY), false);
});

test("a line said once is not said again at the next load", () => {
	const storage = keptStorage({
		done: { line: "Removed the worktree ui and its branch ui." },
	});
	new StandInBrowser(pageParts(), storage);

	const again = new StandInBrowser(pageParts(), storage);

	assert.deepEqual(saidOf(again.parts.said), []);
});

test("a refusal is said under the button that was clicked", () => {
	const storage = keptStorage({ refusal: "It is locked.", place: "row:ui" });

	const browser = new StandInBrowser(pageParts(), storage);

	assert.deepEqual(browser.parts.row.linesAdded(), [
		"why small amber: It is locked.",
	]);
});

test("a refusal of Make it is said under its panel", () => {
	const storage = keptStorage({
		refusal: "/home/me/agents-portal-ui is there already.",
		place: "make",
	});

	const browser = new StandInBrowser(pageParts(), storage);

	assert.deepEqual(browser.parts.makePlace.linesAdded(), [
		"why small amber: /home/me/agents-portal-ui is there already.",
	]);
});

test("a refusal whose greyed button has the same line under it after the reload is not said twice", () => {
	const parts = pageParts();
	const shown = element("span");
	shown.className = "why small muted";
	shown.textContent = "Session 3 works here.";
	parts.row.append(shown);
	const storage = keptStorage({
		refusal: "Session 3 works here.",
		place: "row:ui",
	});

	new StandInBrowser(parts, storage);

	assert.deepEqual(parts.row.linesAdded(), [
		"why small muted: Session 3 works here.",
	]);
});

test("a refusal whose row is no longer there is said above the table", () => {
	const storage = keptStorage({
		refusal: "There is no worktree web.",
		place: "row:web",
	});

	const browser = new StandInBrowser(pageParts(), storage);

	assert.deepEqual(saidOf(browser.parts.said), [
		"p.amber: There is no worktree web.",
	]);
});

test("with nothing kept, nothing is said", () => {
	const browser = new StandInBrowser();

	assert.deepEqual(
		[saidOf(browser.parts.said), browser.parts.row.linesAdded()],
		[[], []],
	);
});
