import assert from "node:assert/strict";
import { test } from "node:test";
import type {
	ActivityEntry,
	QuestionAnsweredEntry,
	QuestionAskedEntry,
} from "../../src/pages/activity-answer.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { TelegramLines } from "../../src/telegram/telegram-lines.ts";
import { Portal } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

const at = "2026-12-04T12:00:00Z";

const asked: QuestionAskedEntry = {
	at,
	what: "question-asked",
	session: 41,
	question: 4,
	text: "Questions on the Activity page\nA. Yes\nB. No",
};

function answered(
	where: QuestionAnsweredEntry["where"],
	answer = "Z",
): QuestionAnsweredEntry {
	return {
		at,
		what: "question-answered",
		session: 41,
		question: 4,
		answer,
		where,
	};
}

function render(feed: readonly ActivityEntry[]): string {
	return new FeedSection(new TimeText("UTC", at), "AP").render(feed).toString();
}

// The rows of the feed's body, each as it reads without its marks.
function rowsOf(feed: readonly ActivityEntry[]): string[] {
	const markup = render(feed).replace(
		/<span class="mark [^"]*">[^<]*<\/span> /g,
		"",
	);
	return bodyRowsOf(markup).map((cells) => cells.join(" | "));
}

// The words a question's line shows of its text.
function firstWordsOf(text: string): string {
	const [row = ""] = rowsOf([{ ...asked, text }]);
	return row.replace("12:00:00 | session 41 | asked question 4: ", "");
}

// The four sentences

test("a question asked reads that its session asked it, with its first words", () => {
	assert.deepEqual(rowsOf([asked]), [
		"12:00:00 | session 41 | asked question 4: Questions on the Activity page",
	]);
});

test("an answer at the terminal reads that the session was given it there", () => {
	assert.deepEqual(rowsOf([answered("terminal", "z")]), [
		"12:00:00 | session 41 | was given the answer to question 4 at the terminal: z",
	]);
});

test("an answer on Telegram reads with no who, the session in the sentence", () => {
	assert.deepEqual(rowsOf([answered("telegram")]), [
		"12:00:00 |  | question 4 of session 41 was answered on Telegram: Z",
	]);
});

test("an answer on the page reads with no who, the session in the sentence", () => {
	assert.deepEqual(rowsOf([answered("page", "B")]), [
		"12:00:00 |  | question 4 of session 41 was answered on the page: B",
	]);
});

test("each session named is a link to its page, in the who or in the sentence", () => {
	const markup = render([asked, answered("terminal"), answered("page", "B")]);

	const links = markup.match(/<a href="\/projects\/AP\/sessions\/41">/g);
	assert.equal(links?.length, 3);
	assert.match(
		markup,
		/<td class="who"><\/td><td><span class="mark amber">question<\/span> question 4 of <a href="\/projects\/AP\/sessions\/41">session 41<\/a> was answered on the page: B<\/td>/,
	);
});

test("a question's lines have the mark question, amber, with an amber strip", () => {
	const markup = render([asked, answered("telegram")]);

	assert.equal(markup.match(/<tr class="strip-amber">/g)?.length, 2);
	assert.equal(
		markup.match(/<span class="mark amber">question<\/span>/g)?.length,
		2,
	);
});

test("a question's line has no place and no first words under it", () => {
	const markup = render([asked]);

	assert.doesNotMatch(markup, /class="where"/);
	assert.doesNotMatch(markup, /class="said"/);
});

// The first words and the answer

test("the first words are the first line with a character that is not white space, trimmed", () => {
	assert.equal(firstWordsOf(" \n\t\n  Which first?  \nA. Yes"), "Which first?");
});

test("a first line of 60 characters is whole", () => {
	assert.equal(firstWordsOf("a".repeat(60)), "a".repeat(60));
});

test("a first line of 61 characters is cut to 60 with …", () => {
	assert.equal(firstWordsOf(`${"a".repeat(60)}b`), `${"a".repeat(59)}…`);
});

test("a text that ends in a line break shows its line alone", () => {
	assert.equal(firstWordsOf("Which first?\n"), "Which first?");
});

test("the first words are escaped", () => {
	assert.match(render([{ ...asked, text: "<b>Which</b>" }]), /&lt;b&gt;Which/);
});

test("an answer of several lines is shown whole on one line, its line breaks as spaces", () => {
	assert.deepEqual(rowsOf([answered("page", "1A,\r\n2B\nand Z\n")]), [
		"12:00:00 |  | question 4 of session 41 was answered on the page: 1A, 2B and Z",
	]);
});

test("a question of a number in the thousands is written as the agents write it", () => {
	assert.deepEqual(rowsOf([{ ...asked, question: 1234 }]), [
		"12:00:00 | session 41 | asked question 1234: Questions on the Activity page",
	]);
});

// Elsewhere

test("the line Telegram would have for an answer on the page has no who", () => {
	const { who, lines } = new TelegramLines("AP").write(
		answered("page", "B"),
		undefined,
	);

	assert.equal(who, "");
	assert.equal(
		lines.text,
		"question 4 of session 41 was answered on the page: B",
	);
});

test("the Activity page renders the four sentences from what the record keeps", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const ask = { session: 1, text: "Which?", options: [] };
	await portal.post("/projects/AP/questions", ask);
	await portal.post("/projects/AP/questions/1/answer", {
		session: 1,
		answer: "A",
	});
	await portal.post("/projects/AP/questions", ask);
	await portal.post("/projects/AP/questions/2/answer-on-page", {
		answer: "B",
	});

	const page = await portal.getPage("/projects/AP/activity");

	const sentences = bodyRowsOf(
		/<table class="feed">[\s\S]*?<\/table>/.exec(page.text)?.[0] ?? "",
	).map(([, who, what]) => `${who} | ${what}`);
	assert.deepEqual(sentences.slice(0, 4), [
		" | question question 2 of session 1 was answered on the page: B",
		"session 1 | question asked question 2: Which?",
		"session 1 | question was given the answer to question 1 at the terminal: A",
		"session 1 | question asked question 1: Which?",
	]);
});
