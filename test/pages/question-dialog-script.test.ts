import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import {
	CLOSE_DELAY_MS,
	CLOSE_FADE_MS,
} from "../../src/pages/question-dialog.ts";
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
// On the page of all projects it has its project and the address of its
// project's questions too.
type DialogQuestion = {
	readonly project?: string;
	readonly questionsAddress?: string;
	readonly number: number;
	readonly session: number;
	readonly sessionName?: string;
	readonly about: string;
	readonly text: string;
	readonly hasOptions: boolean;
};

// The classes of an element or of the dialog.
class StandInClassList {
	readonly #names = new Set<string>();

	add(name: string): void {
		this.#names.add(name);
	}

	remove(...names: string[]): void {
		for (const name of names) {
			this.#names.delete(name);
		}
	}

	toggle(name: string, isOn: boolean): void {
		if (isOn) {
			this.add(name);
		} else {
			this.remove(name);
		}
	}

	contains(name: string): boolean {
		return this.#names.has(name);
	}
}

// An element the script makes or fills.
class StandInElement {
	textContent: unknown = "";
	hidden = true;
	disabled = false;
	type = "";
	className = "";
	readonly dataset: Record<string, string> = {};
	children: StandInElement[] = [];
	readonly classList = new StandInClassList();
	#onClick: () => void = () => undefined;

	get isChosen(): boolean {
		return this.classList.contains("chosen");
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
	".q-countdown",
	".q-stale-head",
	".q-stale-more",
];

// The dialog of the page, with its parts by their selectors.
class StandInDialog {
	open = false;
	readonly classList = new StandInClassList();
	// A dialog with no one address for its questions has none.
	readonly dataset: { questionsAddress?: string } = {
		questionsAddress: QUESTIONS_ADDRESS,
	};
	readonly #closeListeners: (() => void)[] = [];
	readonly parts = new Map(
		PARTS.map((selector) => [selector, new StandInElement()]),
	);

	showModal(): void {
		this.open = true;
	}

	close(): void {
		this.open = false;
		for (const listener of this.#closeListeners) {
			listener();
		}
	}

	addEventListener(kind: string, listener: () => void): void {
		if (kind === "close") {
			this.#closeListeners.push(listener);
		}
	}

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
	readonly openQuestion: (number: number, project?: string) => void;
};

// A page with the dialog's script, and the waiting questions given.
class StandInPage {
	readonly dialog = new StandInDialog();
	readonly calls: Call[] = [];
	readonly pendingCalls: PendingCall<Response>[] = [];
	readonly timers = new StandInTimers();
	readonly functions: Functions;
	#questions: readonly DialogQuestion[];

	constructor(
		questions: readonly DialogQuestion[] = [],
		prefersReducedMotion = false,
	) {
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
				matchMedia: () => ({ matches: prefersReducedMotion }),
			},
			["linesOf", "questionNumbersOf", "openQuestion"],
		) as Functions;
	}

	// The questions of the newest update.
	update(questions: readonly DialogQuestion[]): void {
		this.#questions = questions;
	}

	// The project is the opener's, on the page of all projects.
	open(number: number, project?: string): void {
		this.functions.openQuestion(number, project);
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

const TOO_LATE_CLICK = "Too late: your click on B was not sent.";

for (const [where, place] of [
	["terminal", "at the terminal"],
	["telegram", "on Telegram"],
	["page", "on the page"],
]) {
	test(`a question answered already ${place}: the dialog turns stale with the two lines, and the option clicked is struck through`, async () => {
		const page = new StandInPage([question(ONE_QUESTION)]);
		page.open(63);
		page.box("B.").click();

		await page.answerLast(200, {
			recorded: false,
			question: { session: 48, state: "answered", answer: "A", where },
		});

		assert.equal(page.part(".q-stale-head").textContent, TOO_LATE_CLICK);
		assert.equal(
			page.part(".q-stale-more").textContent,
			`This question was answered already ${place}: A. Session 48 goes on with that answer.`,
		);
		assert.equal(page.dialog.classList.contains("stale"), true);
		assert.equal(page.box("B.").classList.contains("clicked"), true);
		assert.equal(page.box("A.").classList.contains("clicked"), false);
		assert.equal(page.part(".q-outcome").hidden, true);
		assert.equal(page.timers.pendingCount, 0);
	});
}

test("a stale answer of a named session says its name", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(200, {
		recorded: false,
		question: {
			session: 48,
			sessionName: "R&D",
			state: "answered",
			answer: "A",
			where: "terminal",
		},
	});

	assert.equal(
		page.part(".q-stale-more").textContent,
		'This question was answered already at the terminal: A. Session 48 "R&D" goes on with that answer.',
	);
});

test("a stale Z strikes through Z", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("Z.").click();

	await page.answerLast(200, {
		recorded: false,
		question: { session: 48, state: "answered", answer: "A", where: "page" },
	});

	assert.equal(
		page.part(".q-stale-head").textContent,
		"Too late: your click on Z was not sent.",
	);
	assert.equal(page.box("Z.").classList.contains("clicked"), true);
});

test("a stale answer of several numbered questions names the answer and strikes through no option", async () => {
	const page = new StandInPage([question(TWO_QUESTIONS)]);
	page.open(63);
	const [firstA, , , secondB] = page
		.part(".q-text")
		.children.filter(({ className }) => className.includes("q-choice"));
	firstA?.click();
	secondB?.click();

	await page.answerLast(200, {
		recorded: false,
		question: {
			session: 48,
			state: "answered",
			answer: "1A, 2A",
			where: "page",
		},
	});

	assert.equal(
		page.part(".q-stale-head").textContent,
		"Too late: your answer 1A, 2B was not sent.",
	);
	const options = page
		.part(".q-text")
		.children.filter(({ className }) => className.includes("q-choice"));
	assert.ok(options.every((option) => !option.classList.contains("clicked")));
});

test("a stale click on an option line above the numbered questions strikes through only that box", async () => {
	const page = new StandInPage([question(`A. Top\n${TWO_QUESTIONS}`)]);
	page.open(63);
	const [top] = page
		.part(".q-text")
		.children.filter(({ className }) => className.includes("q-choice"));
	top?.click();

	await page.answerLast(200, {
		recorded: false,
		question: { session: 48, state: "answered", answer: "B", where: "page" },
	});

	const struck = page
		.part(".q-text")
		.children.filter(({ classList }) => classList.contains("clicked"));
	assert.deepEqual(struck, [top]);
});

for (const [closedBecause, end] of [
	["asked-again", "asked again."],
	["handed-off", "handed off."],
	["found-dead", "was found dead."],
]) {
	test(`a question closed as ${closedBecause}: the dialog turns stale and says why`, async () => {
		const page = new StandInPage([question(ONE_QUESTION)]);
		page.open(63);
		page.box("B.").click();

		await page.answerLast(200, {
			recorded: false,
			question: { session: 48, state: "closed", closedBecause },
		});

		assert.equal(page.part(".q-stale-head").textContent, TOO_LATE_CLICK);
		assert.equal(
			page.part(".q-stale-more").textContent,
			`This question was closed: session 48 ${end}`,
		);
		assert.equal(page.dialog.classList.contains("stale"), true);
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

// On the page of all projects, where the dialog has no one address and two
// projects each have a question 5

const ALL_PROJECTS_QUESTIONS = ["AP", "XY"].map((project) =>
	question(ONE_QUESTION, {
		project,
		questionsAddress: `/api/projects/${project}/questions`,
		number: 5,
		about: `Project ${project} · session 48 · waits for 3 min`,
	}),
);

function pageOfAllProjects(): StandInPage {
	const page = new StandInPage(ALL_PROJECTS_QUESTIONS);
	page.dialog.dataset.questionsAddress = undefined;
	return page;
}

test("an opener opens the question of its own project, of two of one number", () => {
	const page = pageOfAllProjects();

	page.open(5, "XY");

	assert.equal(page.part(".q-title").textContent, "Question 5");
	assert.equal(
		page.part(".q-meta").textContent,
		"· Project XY · session 48 · waits for 3 min",
	);
});

test("each answer goes to the address of its own project's questions", async () => {
	const page = pageOfAllProjects();

	for (const project of ["AP", "XY"]) {
		page.open(5, project);
		page.box("B.").click();
		await page.answerLast(400, { refusal: "Not answered in this test." });
	}

	assert.deepEqual(
		page.calls.map(({ address }) => address),
		[
			"/api/projects/AP/questions/5/answer-on-page",
			"/api/projects/XY/questions/5/answer-on-page",
		],
	);
});

test("an opener of a project whose question is not in the newest data says it is no longer open", () => {
	const page = pageOfAllProjects();
	page.update(ALL_PROJECTS_QUESTIONS.slice(0, 1));

	page.open(5, "XY");

	assert.equal(page.part(".q-gone").hidden, false);
	assert.deepEqual(page.part(".q-text").children, []);
});

test("an opener with no project does not open a question of a project", () => {
	const page = pageOfAllProjects();

	page.open(5);

	assert.equal(page.part(".q-gone").hidden, false);
});

test("an outcome that arrives once the same number of another project is open is not shown over it", async () => {
	const page = pageOfAllProjects();
	page.open(5, "AP");
	page.box("B.").click();
	page.open(5, "XY");

	await page.answerLast(200, {
		recorded: true,
		question: { session: 48, state: "answered", answer: "B", where: "page" },
	});

	assert.equal(
		page.part(".q-meta").textContent,
		"· Project XY · session 48 · waits for 3 min",
	);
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
		page.part(".q-stale-more").textContent,
		`This question was closed: session 48 "${NAME}" asked again.`,
	);
});

// The dialog closing by itself

const RECORDED = {
	recorded: true,
	question: { session: 48, state: "answered", answer: "B", where: "page" },
};

async function answeredPage(prefersReducedMotion = false) {
	const page = new StandInPage([question(ONE_QUESTION)], prefersReducedMotion);
	page.open(63);
	page.box("B.").click();
	await page.answerLast(200, RECORDED);
	return page;
}

test("an answer recorded: the line shrinks, then the dialog fades and closes after 3 seconds", async () => {
	const page = await answeredPage();

	const countdown = page.part(".q-countdown");
	assert.equal(countdown.hidden, false);
	assert.equal(countdown.classList.contains("run"), true);
	page.timers.advance(CLOSE_DELAY_MS - 1);
	assert.equal(page.dialog.classList.contains("closing"), false);
	page.timers.advance(1);
	assert.equal(page.dialog.classList.contains("closing"), true);
	assert.equal(page.dialog.open, true);
	page.timers.advance(CLOSE_FADE_MS);
	assert.equal(page.dialog.open, false);
});

test("with reduced motion the dialog closes at once after 3 seconds, with no fade", async () => {
	const page = await answeredPage(true);

	page.timers.advance(CLOSE_DELAY_MS);

	assert.equal(page.dialog.open, false);
	assert.equal(page.dialog.classList.contains("closing"), false);
});

test("an answer not sent closes nothing and shows no line", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();

	await page.answerLast(400, { refusal: "Nope." });

	assert.equal(page.part(".q-countdown").hidden, true);
	assert.equal(page.timers.pendingCount, 0);
});

test("closing the dialog before the 3 seconds cancels the pending close, and a question opened again stays open", async () => {
	const page = await answeredPage();

	page.dialog.close();
	page.open(63);
	page.timers.advance(CLOSE_DELAY_MS + CLOSE_FADE_MS);

	assert.equal(page.timers.pendingCount, 0);
	assert.equal(page.dialog.open, true);
});

test("closing the dialog during the fade cancels the fade's close too", async () => {
	const page = await answeredPage();
	page.timers.advance(CLOSE_DELAY_MS);

	page.dialog.close();

	assert.equal(page.timers.pendingCount, 0);
	assert.equal(page.dialog.classList.contains("closing"), false);
});

test("a question opened again has no stale look, no line and no pending close", async () => {
	const page = new StandInPage([question(ONE_QUESTION)]);
	page.open(63);
	page.box("B.").click();
	await page.answerLast(200, {
		recorded: false,
		question: { session: 48, state: "answered", answer: "A", where: "page" },
	});

	page.dialog.close();
	page.open(63);

	assert.equal(page.dialog.classList.contains("stale"), false);
	assert.equal(page.part(".q-countdown").hidden, true);
	assert.equal(page.box("B.").classList.contains("clicked"), false);
});
