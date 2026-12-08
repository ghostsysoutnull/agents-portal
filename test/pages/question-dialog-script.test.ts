import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { questionDialogScript } from "../../src/pages/question-dialog-script.ts";
import {
	PendingCall,
	runScript,
	StandInTimers,
	scriptOf,
} from "./script-stand-ins.ts";

// The dialog's script, run without a browser: the dialog's parts, the
// elements it makes and the calls it sends are stand-ins.

const QUESTIONS_ADDRESS = "/api/projects/AP/questions";
const CALL_LIMIT_MS = 20_000;

type Line = {
	readonly line: string;
	readonly letter?: string;
	readonly number?: string;
};

// What the dialog shows of a waiting question, as the page's data holds it.
type DialogQuestion = {
	readonly number: number;
	readonly session: number;
	readonly sessionName?: string;
	readonly about: string;
	readonly text: string;
	readonly hasOptions: boolean;
};

// An element the script makes or fills.
class StandInElement {
	textContent: unknown = "";
	hidden = true;
	disabled = false;
	type = "";
	className = "";
	readonly dataset: Record<string, string> = {};
	children: StandInElement[] = [];
	readonly #chosen = new Set<string>();
	#onClick: () => void = () => undefined;

	readonly classList = {
		toggle: (name: string, isOn: boolean) =>
			isOn ? this.#chosen.add(name) : this.#chosen.delete(name),
	};

	get isChosen(): boolean {
		return this.#chosen.has("chosen");
	}

	addEventListener(_kind: string, listener: () => void): void {
		this.#onClick = listener;
	}

	click(): void {
		this.#onClick();
	}

	replaceChildren(...children: StandInElement[]): void {
		this.children = children;
	}

	querySelectorAll(selector: string): StandInElement[] {
		return selector === ".q-choice"
			? this.children.filter(({ className }) => className.includes("q-choice"))
			: [];
	}
}

const PARTS = [
	".q-title",
	".q-meta",
	".q-text",
	".q-how",
	".q-terminal",
	".q-session",
	".q-gone",
	".q-number",
	".q-outcome",
	".q-close",
];

// The dialog of the page, with its parts by their selectors.
class StandInDialog {
	open = false;
	readonly dataset = { questionsAddress: QUESTIONS_ADDRESS };
	readonly parts = new Map(
		PARTS.map((selector) => [selector, new StandInElement()]),
	);

	showModal(): void {
		this.open = true;
	}

	close(): void {
		this.open = false;
	}

	addEventListener(): void {}

	querySelector(selector: string): StandInElement {
		const part = this.parts.get(selector);
		assert.ok(part, `the dialog has ${selector}`);
		return part;
	}

	querySelectorAll(selectors: string): StandInElement[] {
		return selectors
			.split(", ")
			.map((selector) => this.querySelector(selector));
	}
}

type Call = { readonly address: string; readonly init: RequestInit };

type Functions = {
	readonly linesOf: (text: string) => Line[];
	readonly questionNumbersOf: (lines: Line[]) => string[];
	readonly openQuestion: (number: number) => void;
};

// A page with the dialog's script, and the waiting questions given.
class StandInPage {
	readonly dialog = new StandInDialog();
	readonly calls: Call[] = [];
	readonly pendingCalls: PendingCall<Response>[] = [];
	readonly timers = new StandInTimers();
	readonly functions: Functions;
	#questions: readonly DialogQuestion[];

	constructor(questions: readonly DialogQuestion[] = []) {
		this.#questions = questions;
		const document = {
			getElementById: (id: string) =>
				id === "q-dialog"
					? this.dialog
					: { textContent: JSON.stringify(this.#questions) },
			createElement: () => new StandInElement(),
			addEventListener: () => undefined,
		};
		this.functions = runScript(
			scriptOf(
				questionDialogScript(
					Temporal.Duration.from({ milliseconds: CALL_LIMIT_MS }),
				),
			),
			{
				document,
				fetch: (address: string, init: RequestInit) =>
					this.#call(address, init),
				setTimeout: this.timers.setTimeout,
				clearTimeout: this.timers.clearTimeout,
			},
			["linesOf", "questionNumbersOf", "openQuestion"],
		) as Functions;
	}

	// The questions of the newest update.
	update(questions: readonly DialogQuestion[]): void {
		this.#questions = questions;
	}

	open(number: number): void {
		this.functions.openQuestion(number);
	}

	part(selector: string): StandInElement {
		return this.dialog.querySelector(selector);
	}

	// The box of the option line that starts with the words given.
	box(start: string): StandInElement {
		const box = this.part(".q-text").children.find(
			({ className, textContent }) =>
				className.includes("q-choice") && String(textContent).startsWith(start),
		);
		assert.ok(box, `a box starts with ${start}`);
		return box;
	}

	// The answers sent, in order.
	answersSent(): unknown[] {
		return this.calls.map(({ init }) => JSON.parse(String(init.body)).answer);
	}

	// Answers the last call with the status and the body given, and lets the
	// script take it in.
	async answerLast(status: number, body: object): Promise<void> {
		this.pendingCalls
			.at(-1)
			?.answer(new Response(JSON.stringify(body), { status }));
		await setImmediate();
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

function question(text: string, changes: Partial<DialogQuestion> = {}) {
	return {
		number: 63,
		session: 48,
		about: "session 48, on AP-119 (The title) · waits for 3 min",
		text,
		hasOptions: true,
		...changes,
	};
}

const ONE_QUESTION = "Which first?\nA. The page\nB. The tool\nZ. All starred";
const TWO_QUESTIONS =
	"1. Which first?\nA. The page\nB. The tool\n2. And then?\nA. Push\nB. Wait\nZ. All starred: 1A, 2A";

function lettersOf(lines: Line[]): (string | undefined)[] {
	return lines.map(({ letter }) => letter);
}

// The lines

test("an option line is a capital letter, a full stop and a space at its start, after white space or none", () => {
	const { linesOf } = new StandInPage().functions;

	const lines = linesOf(
		"A. Yes\n  B. No\nC.No space\nd. Small\nAB. Two\n\tZ. All",
	);

	assert.deepEqual(lettersOf(lines), [
		"A",
		"B",
		undefined,
		undefined,
		undefined,
		"Z",
	]);
});

test("an option line is its numbered line's, and one above any numbered line is no number's", () => {
	const { linesOf } = new StandInPage().functions;

	const lines = linesOf("A. First\n1. Which?\nB. Second\n 10. And?\nC. Third");

	assert.deepEqual(
		lines.map(({ letter, number }) => `${letter ?? "-"}${number ?? "-"}`),
		["A", "--", "B1", "--", "C10"],
	);
});

test("the numbered questions are those with an option under them other than Z, sorted as numbers", () => {
	const { linesOf, questionNumbersOf } = new StandInPage().functions;

	const numbers = questionNumbersOf(
		linesOf(
			"10. Last?\nA. Yes\n2. Second?\nA. Yes\n3. A note:\nNo option\n4. Only Z\nZ. All",
		),
	);

	assert.deepEqual(numbers, ["2", "10"]);
});

// The question opened

test("an opened question shows its head, its text line by line, and a box for each option", () => {
	const page = new StandInPage([question(ONE_QUESTION)]);

	page.open(63);

	assert.equal(page.dialog.open, true);
	assert.equal(page.part(".q-title").textContent, "Question 63");
	assert.equal(
		page.part(".q-meta").textContent,
		"· session 48, on AP-119 (The title) · waits for 3 min",
	);
	assert.deepEqual(
		page
			.part(".q-text")
			.children.map(({ className, textContent }) => [className, textContent]),
		[
			["", "Which first?"],
			["q-choice", "A. The page"],
			["q-choice", "B. The tool"],
			["q-choice q-all", "Z. All starred"],
		],
	);
	assert.equal(page.part(".q-how").hidden, false);
	assert.equal(page.part(".q-terminal").hidden, true);
});

for (const [what, opened] of [
	["asked with no options", question(ONE_QUESTION, { hasOptions: false })],
	["with no option line", question("Which first, the page or the tool?")],
] as const) {
	test(`a question ${what} has no box, and says to answer at the terminal of its session`, () => {
		const page = new StandInPage([opened]);

		page.open(63);

		assert.ok(
			page.part(".q-text").children.every(({ className }) => className === ""),
		);
		assert.equal(page.part(".q-how").hidden, true);
		assert.equal(page.part(".q-terminal").hidden, false);
		assert.equal(page.part(".q-session").textContent, "session 48");
	});
}

test("an opener whose question is not in the newest data says it is no longer open, with no option", () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.update([]);

	page.open(63);

	assert.equal(page.part(".q-title").textContent, "Question 63");
	assert.equal(page.part(".q-gone").hidden, false);
	assert.equal(page.part(".q-number").textContent, 63);
	assert.deepEqual(page.part(".q-text").children, []);
	assert.equal(page.part(".q-how").hidden, true);
	assert.equal(page.part(".q-terminal").hidden, true);
});

// Answering

test("a click on an option of a text with no numbered question sends its letter at once, to the address of the page's answer", () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);

	page.box("B.").click();

	assert.deepEqual(
		page.calls.map(({ address, init: { signal: _signal, ...init } }) => ({
			address,
			init,
		})),
		[
			{
				address: "/api/projects/AP/questions/63/answer-on-page",
				init: {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ answer: "B" }),
				},
			},
		],
	);
});

test("a click on an option of the one numbered question sends its letter at once", () => {
	const page = new StandInPage([question("1. Which?\nA. Yes\nB. No")]);
	page.open(63);

	page.box("A.").click();

	assert.deepEqual(page.answersSent(), ["A"]);
});

test("with several numbered questions a click chooses, and the answer goes once each has a choice", () => {
	const page = new StandInPage([question(TWO_QUESTIONS)]);
	page.open(63);

	page.box("B. The tool").click();
	const sentAfterOne = page.answersSent().length;
	page.box("A. Push").click();

	assert.equal(sentAfterOne, 0);
	assert.deepEqual(page.answersSent(), ["1B, 2A"]);
});

test("a second click on an option of the same question changes its choice, and shows it chosen", () => {
	const page = new StandInPage([question(TWO_QUESTIONS)]);
	page.open(63);

	page.box("B. The tool").click();
	page.box("A. The page").click();

	assert.equal(page.box("A. The page").isChosen, true);
	assert.equal(page.box("B. The tool").isChosen, false);
	assert.equal(page.box("A. Push").isChosen, false);
	assert.deepEqual(page.answersSent(), []);
});

test("the choices are sent in the order of their numbers as numbers, 2 before 10", () => {
	const page = new StandInPage([
		question("10. Last?\nA. Yes\nB. No\n2. First?\nC. Yes\nD. No"),
	]);
	page.open(63);

	page.box("A.").click();
	page.box("D.").click();

	assert.deepEqual(page.answersSent(), ["2D, 10A"]);
});

test("a click on Z sends Z at once, whatever was chosen", () => {
	const page = new StandInPage([question(TWO_QUESTIONS)]);
	page.open(63);
	page.box("B. The tool").click();

	page.box("Z.").click();

	assert.deepEqual(page.answersSent(), ["Z"]);
});

test("an option line above the first numbered question sends its letter at once", () => {
	const page = new StandInPage([question(`C. Neither\n${TWO_QUESTIONS}`)]);
	page.open(63);

	page.box("C.").click();

	assert.deepEqual(page.answersSent(), ["C"]);
});

test("a click while the answer is under way sends nothing", () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	page.box("A.").click();

	assert.deepEqual(page.answersSent(), ["B"]);
});

// What the dialog says after

test("an answer recorded: the dialog says so, and its text stays with its options answering nothing more", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(200, {
		recorded: true,
		question: { session: 48, state: "answered", answer: "B", where: "page" },
	});

	assert.equal(
		page.part(".q-outcome").textContent,
		"Answered: B. Session 48 goes on with it.",
	);
	assert.equal(page.part(".q-outcome").hidden, false);
	const options = page
		.part(".q-text")
		.children.filter(({ className }) => className.includes("q-choice"));
	assert.ok(options.length > 0);
	assert.ok(options.every(({ disabled }) => disabled));
	assert.equal(page.part(".q-how").hidden, true);
});

for (const [where, place] of [
	["terminal", "at the terminal"],
	["telegram", "on Telegram"],
	["page", "on the page"],
]) {
	test(`a question answered already ${place}: the dialog says so, with the answer that holds`, async () => {
		const page = new StandInPage([question(ONE_QUESTION)]);
		page.open(63);
		page.box("B.").click();

		await page.answerLast(200, {
			recorded: false,
			question: { session: 48, state: "answered", answer: "A", where },
		});

		assert.equal(
			page.part(".q-outcome").textContent,
			`It was answered already ${place}: A.`,
		);
	});
}

for (const [closedBecause, end] of [
	["asked-again", "asked again."],
	["handed-off", "handed off."],
	["found-dead", "was found dead."],
]) {
	test(`a question closed as ${closedBecause}: the dialog says why`, async () => {
		const page = new StandInPage([question(ONE_QUESTION)]);
		page.open(63);
		page.box("B.").click();

		await page.answerLast(200, {
			recorded: false,
			question: { session: 48, state: "closed", closedBecause },
		});

		assert.equal(
			page.part(".q-outcome").textContent,
			`It was closed: session 48 ${end}`,
		);
	});
}

test("a refusal: the answer was not sent, with the portal's line, and the options stay to click again", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(400, {
		refusal: "The answer is empty: write the answer the human gave.",
	});
	page.box("A.").click();

	assert.equal(
		page.part(".q-outcome").textContent,
		"The answer was not sent: The answer is empty: write the answer the human gave.",
	);
	assert.equal(page.part(".q-text").children.length, 4);
	assert.deepEqual(page.answersSent(), ["B", "A"]);
});

test("no answer within 20 seconds: the call is stopped, and the portal did not answer", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	page.timers.advance(CALL_LIMIT_MS - 1);
	const outcomeBefore = page.part(".q-outcome").hidden;
	page.timers.advance(1);
	await setImmediate();

	assert.equal(outcomeBefore, true);
	assert.equal(
		page.part(".q-outcome").textContent,
		"The answer was not sent: the portal did not answer.",
	);
});

test("an answer that is not JSON: the portal did not answer", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	page.pendingCalls
		.at(-1)
		?.answer(new Response("Bad gateway", { status: 502 }));
	await setImmediate();

	assert.equal(
		page.part(".q-outcome").textContent,
		"The answer was not sent: the portal did not answer.",
	);
});

test("an outcome that arrives once another question is open is not shown over it", async () => {
	const page = new StandInPage([
		question(ONE_QUESTION),
		question(ONE_QUESTION, { number: 64 }),
	]);
	page.open(63);
	page.box("B.").click();
	page.open(64);

	await page.answerLast(200, {
		recorded: true,
		question: { session: 48, state: "answered", answer: "B", where: "page" },
	});

	assert.equal(page.part(".q-title").textContent, "Question 64");
	assert.equal(page.part(".q-outcome").hidden, true);
});

// A session with its name

// A name with characters that markup would take for its own: the dialog
// writes text, never markup.
const NAME = "R&D <b>'s page";

test("a question with no option line says to answer at the terminal of its session, with its name", () => {
	const page = new StandInPage([
		question("Which first?", { sessionName: NAME }),
	]);

	page.open(63);

	assert.equal(page.part(".q-session").textContent, `session 48 "${NAME}"`);
});

test("an answer recorded for a named session says it goes on with it, with its name", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(200, {
		recorded: true,
		question: {
			session: 48,
			sessionName: NAME,
			state: "answered",
			answer: "B",
			where: "page",
		},
	});

	assert.equal(
		page.part(".q-outcome").textContent,
		`Answered: B. Session 48 "${NAME}" goes on with it.`,
	);
});

test("a question of a named session closed as it asked again says so, with its name", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(200, {
		recorded: false,
		question: {
			session: 48,
			sessionName: NAME,
			state: "closed",
			closedBecause: "asked-again",
		},
	});

	assert.equal(
		page.part(".q-outcome").textContent,
		`It was closed: session 48 "${NAME}" asked again.`,
	);
});
