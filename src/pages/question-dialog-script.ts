import { ANSWER_PLACES } from "./answer-places.ts";
import { Html } from "./html.ts";
import { QUESTION_DIALOG_ID } from "./question-dialog.ts";
import { WAITING_QUESTIONS_ID } from "./waiting-questions-data.ts";

// The script of the dialog in which a waiting question is opened and
// answered. One listener on the whole page finds the openers, because each
// update brings new ones; a question is read, when it is opened, from the
// data the newest update brought. An option is a line "B. ..." of the text;
// under a numbered line "2. ..." it is that numbered question's. A click on
// an option answers at once, unless the text holds several numbered
// questions: then the answer, such as "1A, 2B", goes once each has a choice.
// Z answers "Z" at once. While a call is under way a click on an option does
// nothing, and a call with no answer after the call limit, 20 seconds in the
// page, is stopped and has ended with no answer. Without the script the
// openers do nothing.
export function questionDialogScript(callLimit: Temporal.Duration): Html {
	return new Html(String.raw`<script>
const ANSWER_CALL_LIMIT_MS = ${callLimit.total("milliseconds")};
const ANSWER_PLACES = ${JSON.stringify(ANSWER_PLACES)};
const CLOSINGS = { "asked-again": "asked again.", "handed-off": "handed off.", "found-dead": "was found dead." };
const NOT_ANSWERED = "the portal did not answer.";
const QUESTION_OPENER = "button[data-question]";
const OPTION_LINE = /^\s*([A-Z])\.\s/;
const NUMBERED_LINE = /^\s*([0-9]+)\.\s/;
const ALL_PREFERENCES = "Z";
const questionDialog = document.getElementById("${QUESTION_DIALOG_ID}");
let shownQuestion = 0;
let isAnswering = false;
// Each line of a text, and for an option line its letter and the number of
// the numbered line above it, "" for none.
function linesOf(text) {
	let number = "";
	return text.split("\n").map((line) => {
		number = NUMBERED_LINE.exec(line)?.[1] ?? number;
		const letter = OPTION_LINE.exec(line)?.[1];
		return letter === undefined ? { line } : { line, letter, number };
	});
}
// The numbered questions, in the order of their numbers as numbers: the
// numbered lines with an option under them other than Z.
function questionNumbersOf(lines) {
	const numbers = lines
		.filter(({ letter, number }) => letter !== undefined && letter !== ALL_PREFERENCES && number !== "")
		.map(({ number }) => number);
	return [...new Set(numbers)].sort((one, other) => Number(one) - Number(other));
}
function answersAtOnce(option, numbers) {
	return option.letter === ALL_PREFERENCES || option.number === "" || numbers.length < 2;
}
// Such as "1A, 2B" once each numbered question has a choice; undefined before.
function answerOf(chosen, numbers) {
	if (!numbers.every((number) => chosen.has(number))) {
		return undefined;
	}
	return numbers.map((number) => number + chosen.get(number)).join(", ");
}
// A session as the page writes it, after the word given, "session" or
// "Session": its number, then its name between quotation marks when it has
// one, such as session 48 "telegram formatting".
function sessionWords(word, { session, sessionName }) {
	const name = sessionName === undefined ? "" : ' "' + sessionName + '"';
	return word + " " + session + name;
}
// What the dialog says of what the portal answered: {recorded, question}.
function outcomeLineOf({ recorded, question }) {
	if (recorded) {
		return "Answered: " + question.answer + ". " + sessionWords("Session", question) + " goes on with it.";
	}
	if (question.state === "answered") {
		const place = ANSWER_PLACES[question.where] ?? question.where;
		return "It was answered already " + place + ": " + question.answer + ".";
	}
	return "It was closed: " + sessionWords("session", question) + " " + CLOSINGS[question.closedBecause];
}
function notSentLineOf(reason) {
	return "The answer was not sent: " + reason;
}
// The line to show, and whether the answer reached the portal. A refusal
// gives the portal's own line; anything else that fails, none.
async function answerLineOf(number, answer, signal) {
	try {
		const response = await fetch(questionDialog.dataset.questionsAddress + "/" + number + "/answer-on-page", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ answer }),
			signal,
		});
		const body = await response.json();
		if (response.ok) {
			return { line: outcomeLineOf(body), isSent: true };
		}
		return { line: notSentLineOf(typeof body.refusal === "string" ? body.refusal : NOT_ANSWERED), isSent: false };
	} catch {
		return { line: notSentLineOf(NOT_ANSWERED), isSent: false };
	}
}
async function sendAnswer(number, answer) {
	isAnswering = true;
	const limit = new AbortController();
	const timer = setTimeout(() => limit.abort(), ANSWER_CALL_LIMIT_MS);
	const outcome = await answerLineOf(number, answer, limit.signal);
	clearTimeout(timer);
	isAnswering = false;
	if (number === shownQuestion) {
		showOutcome(outcome);
	}
}
function part(selector) {
	return questionDialog.querySelector(selector);
}
// The text stays, as in the sample. Once the answer reached the portal its
// options answer nothing more; when it was not sent they stay, to click again.
function showOutcome({ line, isSent }) {
	const outcome = part(".q-outcome");
	outcome.textContent = line;
	outcome.hidden = false;
	if (isSent) {
		for (const option of part(".q-text").querySelectorAll(".q-choice")) {
			option.disabled = true;
		}
		part(".q-how").hidden = true;
	}
}
function waitingQuestions() {
	return JSON.parse(document.getElementById("${WAITING_QUESTIONS_ID}")?.textContent ?? "[]");
}
function openQuestion(number) {
	shownQuestion = number;
	for (const line of questionDialog.querySelectorAll(".q-how, .q-terminal, .q-gone, .q-outcome")) {
		line.hidden = true;
	}
	part(".q-title").textContent = "Question " + number;
	part(".q-meta").textContent = "";
	part(".q-text").replaceChildren();
	const question = waitingQuestions().find((waiting) => waiting.number === number);
	if (question === undefined) {
		part(".q-number").textContent = number;
		part(".q-gone").hidden = false;
	} else {
		showQuestion(question);
	}
	if (!questionDialog.open) {
		questionDialog.showModal();
	}
}
// A question with no options recorded, or with no option line, has no box.
function showQuestion(question) {
	part(".q-meta").textContent = "· " + question.about;
	const lines = linesOf(question.text);
	const isAnswerable = question.hasOptions && lines.some(({ letter }) => letter !== undefined);
	const choosing = { number: question.number, numbers: questionNumbersOf(lines), chosen: new Map() };
	part(".q-text").replaceChildren(
		...lines.map((line) => (isAnswerable && line.letter !== undefined ? optionBox(line, choosing) : textLine(line.line))),
	);
	part(".q-how").hidden = !isAnswerable;
	part(".q-terminal").hidden = isAnswerable;
	part(".q-session").textContent = sessionWords("session", question);
}
function textLine(line) {
	const shown = document.createElement("div");
	shown.textContent = line;
	return shown;
}
function optionBox(option, choosing) {
	const box = document.createElement("button");
	box.type = "button";
	box.className = option.letter === ALL_PREFERENCES ? "q-choice q-all" : "q-choice";
	box.textContent = option.line;
	box.dataset.number = option.number;
	box.dataset.letter = option.letter;
	box.addEventListener("click", () => choose(option, choosing));
	return box;
}
function choose(option, { number, numbers, chosen }) {
	if (isAnswering) {
		return;
	}
	if (answersAtOnce(option, numbers)) {
		sendAnswer(number, option.letter);
		return;
	}
	chosen.set(option.number, option.letter);
	for (const box of part(".q-text").querySelectorAll(".q-choice")) {
		box.classList.toggle("chosen", chosen.get(box.dataset.number) === box.dataset.letter);
	}
	const answer = answerOf(chosen, numbers);
	if (answer !== undefined) {
		sendAnswer(number, answer);
	}
}
document.addEventListener("click", (event) => {
	const opener = event.target.closest?.(QUESTION_OPENER);
	if (opener) {
		openQuestion(Number(opener.dataset.question));
	}
});
part(".q-close").addEventListener("click", () => questionDialog.close());
questionDialog.addEventListener("click", (event) => {
	if (event.target === questionDialog) {
		questionDialog.close();
	}
});
</script>`);
}
