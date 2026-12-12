import { ANSWER_PLACES } from "./answer-places.ts";
import { Html } from "./html.ts";
import {
	CLOSE_DELAY_MS,
	CLOSE_FADE_MS,
	QUESTION_DIALOG_ID,
} from "./question-dialog.ts";
import { WAITING_QUESTIONS_ID } from "./waiting-questions-data.ts";

// The script of the dialog in which a waiting question is opened and
// answered. One listener on the whole page finds the openers, because each
// update brings new ones; a question is read, when it is opened, from the
// data the newest update brought. An option is a line "B. ..." of the text;
// under a numbered line "2. ..." it is that numbered question's. A click on
// an option answers at once, unless the text holds several numbered
// questions: then the answer, such as "1A, 2B", goes once each has a choice.
// Z answers "Z" at once. A question is known by its number and its project:
// on the page of all projects the opener and the data name the project, and
// the data the address of its project's questions; on a project's page
// neither names one, and the dialog has the one address. An answer recorded
// closes the dialog after a delay, with a fade; the dialog's closing by any other way cancels that. An
// answer that came too late, for the question was no longer open, turns the
// dialog stale and leaves it open. While a call is under way a click on an option does
// nothing, and a call with no answer after the call limit, 20 seconds in the
// page, is stopped and has ended with no answer. Without the script the
// openers do nothing.
export function questionDialogScript(callLimit: Temporal.Duration): Html {
	return new Html(String.raw`<script>
const ANSWER_CALL_LIMIT_MS = ${callLimit.total("milliseconds")};
const ANSWER_PLACES = ${JSON.stringify(ANSWER_PLACES)};
const CLOSINGS = { "asked-again": "asked again.", "handed-off": "handed off.", "found-dead": "was found dead." };
const NOT_ANSWERED = "the portal did not answer.";
const CLOSE_DELAY_MS = ${CLOSE_DELAY_MS};
const CLOSE_FADE_MS = ${CLOSE_FADE_MS};
const QUESTION_OPENER = "button[data-question]";
const OPTION_LINE = /^\s*([A-Z])\.\s/;
const NUMBERED_LINE = /^\s*([0-9]+)\.\s/;
const ALL_PREFERENCES = "Z";
const questionDialog = document.getElementById("${QUESTION_DIALOG_ID}");
let shownQuestion = {};
let isAnswering = false;
let pendingCloses = [];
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
function isSameQuestion(one, other) {
	return one.number === other.number && one.project === other.project;
}
function answerAddressOf(question) {
	const questionsAddress = question.questionsAddress ?? questionDialog.dataset.questionsAddress;
	return questionsAddress + "/" + question.number + "/answer-on-page";
}
// What the dialog says of what the portal answered: {recorded, question}.
// A recorded answer is a line to show; one that came too late is the two
// lines of the stale box.
function outcomeOf({ recorded, question }, answer) {
	if (recorded) {
		return { isSent: true, line: "Answered: " + question.answer + ". " + sessionWords("Session", question) + " goes on with it." };
	}
	return { isSent: true, stale: { head: tooLateLineOf(answer), more: whyStaleLineOf(question) } };
}
// A letter is a click; anything else, such as "1A, 2B", is an answer.
function tooLateLineOf(answer) {
	const what = answer.length === 1 ? "your click on " + answer : "your answer " + answer;
	return "Too late: " + what + " was not sent.";
}
function whyStaleLineOf(question) {
	if (question.state === "answered") {
		const place = ANSWER_PLACES[question.where] ?? question.where;
		return "This question was answered already " + place + ": " + question.answer + ". " + sessionWords("Session", question) + " goes on with that answer.";
	}
	return "This question was closed: " + sessionWords("session", question) + " " + CLOSINGS[question.closedBecause];
}
function notSentLineOf(reason) {
	return "The answer was not sent: " + reason;
}
// What to show, and whether the answer reached the portal. A refusal
// gives the portal's own line; anything else that fails, none.
async function outcomeOfCall(question, answer, signal) {
	try {
		const response = await fetch(answerAddressOf(question), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ answer }),
			signal,
		});
		const body = await response.json();
		if (response.ok) {
			return outcomeOf(body, answer);
		}
		return { line: notSentLineOf(typeof body.refusal === "string" ? body.refusal : NOT_ANSWERED), isSent: false };
	} catch {
		return { line: notSentLineOf(NOT_ANSWERED), isSent: false };
	}
}
// The option clicked is given when one click was the answer, undefined for
// the answer of several numbered questions.
async function sendAnswer(question, answer, clickedOption) {
	isAnswering = true;
	const limit = new AbortController();
	const timer = setTimeout(() => limit.abort(), ANSWER_CALL_LIMIT_MS);
	const outcome = await outcomeOfCall(question, answer, limit.signal);
	clearTimeout(timer);
	isAnswering = false;
	if (isSameQuestion(question, shownQuestion)) {
		showOutcome(outcome, clickedOption);
	}
}
function part(selector) {
	return questionDialog.querySelector(selector);
}
// The text stays, as in the sample. Once the answer reached the portal its
// options answer nothing more; when it was not sent they stay, to click again.
function showOutcome({ line, isSent, stale }, clickedOption) {
	if (isSent) {
		lockOptions();
	}
	if (stale !== undefined) {
		showStale(stale, clickedOption);
		return;
	}
	showLine(line);
	if (isSent) {
		closeAfterDelay();
	}
}
function lockOptions() {
	for (const option of part(".q-text").querySelectorAll(".q-choice")) {
		option.disabled = true;
	}
	part(".q-how").hidden = true;
}
function showLine(line) {
	const outcome = part(".q-outcome");
	outcome.textContent = line;
	outcome.hidden = false;
}
function isBoxOf(box, option) {
	return option !== undefined && box.dataset.letter === option.letter && box.dataset.number === option.number;
}
// The option clicked is struck through; an answer of several numbered
// questions has none.
function showStale({ head, more }, clickedOption) {
	part(".q-stale-head").textContent = head;
	part(".q-stale-more").textContent = more;
	for (const option of part(".q-text").querySelectorAll(".q-choice")) {
		option.classList.toggle("clicked", isBoxOf(option, clickedOption));
	}
	questionDialog.classList.add("stale");
}
// The line shrinks over the delay; then the dialog fades, or with reduced
// motion closes at once.
function closeAfterDelay() {
	const countdown = part(".q-countdown");
	countdown.hidden = false;
	countdown.offsetWidth; // a read, so the line starts full before it shrinks
	countdown.classList.add("run");
	pendingCloses = [setTimeout(fadeAndClose, CLOSE_DELAY_MS)];
}
function fadeAndClose() {
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
		questionDialog.close();
		return;
	}
	questionDialog.classList.add("closing");
	pendingCloses = [setTimeout(() => questionDialog.close(), CLOSE_FADE_MS)];
}
// The dialog closed, by any way: what was pending is forgotten, and what it
// looked like is cleared.
function forgetClosing() {
	for (const timer of pendingCloses) {
		clearTimeout(timer);
	}
	pendingCloses = [];
	questionDialog.classList.remove("stale", "closing");
	part(".q-countdown").classList.remove("run");
	part(".q-countdown").hidden = true;
}
function waitingQuestions() {
	return JSON.parse(document.getElementById("${WAITING_QUESTIONS_ID}")?.textContent ?? "[]");
}
function openQuestion(number, project) {
	shownQuestion = { number, project };
	forgetClosing();
	for (const line of questionDialog.querySelectorAll(".q-how, .q-terminal, .q-gone, .q-outcome")) {
		line.hidden = true;
	}
	part(".q-title").textContent = "Question " + number;
	part(".q-meta").textContent = "";
	part(".q-text").replaceChildren();
	const question = waitingQuestions().find((waiting) => isSameQuestion(waiting, shownQuestion));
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
	const choosing = { question, numbers: questionNumbersOf(lines), chosen: new Map() };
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
function choose(option, { question, numbers, chosen }) {
	if (isAnswering) {
		return;
	}
	if (answersAtOnce(option, numbers)) {
		sendAnswer(question, option.letter, option);
		return;
	}
	chosen.set(option.number, option.letter);
	for (const box of part(".q-text").querySelectorAll(".q-choice")) {
		box.classList.toggle("chosen", chosen.get(box.dataset.number) === box.dataset.letter);
	}
	const answer = answerOf(chosen, numbers);
	if (answer !== undefined) {
		sendAnswer(question, answer);
	}
}
document.addEventListener("click", (event) => {
	const opener = event.target.closest?.(QUESTION_OPENER);
	if (opener) {
		openQuestion(Number(opener.dataset.question), opener.dataset.project);
	}
});
questionDialog.addEventListener("close", forgetClosing);
part(".q-close").addEventListener("click", () => questionDialog.close());
questionDialog.addEventListener("click", (event) => {
	if (event.target === questionDialog) {
		questionDialog.close();
	}
});
</script>`);
}
