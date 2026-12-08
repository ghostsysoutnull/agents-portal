import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskedQuestion } from "../../src/telegram/question-answer.ts";
import {
	type NamedItem,
	QuestionMessage,
} from "../../src/telegram/question-message.ts";

const ITEM: NamedItem = { id: "AP-192", title: "The Telegram look" };

const WITH_OPTIONS = [
	"1. What next?",
	"A. ⭐ The first.",
	"B. The second.",
	"Z. All my preferences (A).",
].join("\n");

function questionOf(text: string, options: readonly string[]): AskedQuestion {
	return { number: 1, session: 56, text, options };
}

function messageOf(text: string, options: readonly string[]): QuestionMessage {
	return new QuestionMessage({
		project: "AP",
		question: questionOf(text, options),
		item: ITEM,
	});
}

const OPTIONS = ["A", "B", "Z"];

function sentWith(text: string, options = OPTIONS) {
	return messageOf(text, options).toSend();
}

// The text that an entity covers.
function coveredBy(
	{ text, entities }: ReturnType<typeof sentWith>,
	type: string,
): string[] {
	return (entities ?? [])
		.filter((entity) => entity.type === type)
		.map(({ offset, length }) => text.slice(offset, offset + length));
}

function greenButtons(message: QuestionMessage): string[] {
	const [row = []] = message.toSend().reply_markup?.inline_keyboard ?? [];
	return row.filter(({ style }) => style === "success").map(({ text }) => text);
}

test("the first line is bold, with the work item's id in monospace", () => {
	const sent = sentWith(WITH_OPTIONS);

	assert.deepEqual(coveredBy(sent, "code").slice(0, 1), ["AP-192"]);
	assert.equal(
		coveredBy(sent, "bold")[0],
		"AP · session 56 asks, on AP-192 (The Telegram look)",
	);
});

test("a question with no work item has a bold first line and no monospace", () => {
	const sent = new QuestionMessage({
		project: "AP",
		question: questionOf(WITH_OPTIONS, OPTIONS),
	}).toSend();

	assert.equal(coveredBy(sent, "bold")[0], "AP · session 56 asks");
	assert.deepEqual(coveredBy(sent, "code"), []);
});

test("each option line is a block of code of its own, and a numbered line is bold", () => {
	const sent = sentWith(WITH_OPTIONS);

	assert.deepEqual(coveredBy(sent, "pre"), [
		"A. ⭐ The first.",
		"B. The second.",
		"Z. All my preferences (A).",
	]);
	assert.deepEqual(coveredBy(sent, "bold").slice(1), ["1. What next?"]);
});

test("the words are the question's, line for line", () => {
	assert.equal(
		sentWith(WITH_OPTIONS).text,
		`AP · session 56 asks, on AP-192 (The Telegram look)\n\n${WITH_OPTIONS}`,
	);
});

test("an indented option line and a numbered line with leading space are told as the page tells them", () => {
	const sent = sentWith("  3. Which?\n  A. one\nA.two");

	assert.deepEqual(coveredBy(sent, "pre"), ["  A. one"]);
	assert.deepEqual(coveredBy(sent, "bold").slice(1), ["  3. Which?"]);
});

test("a lower-case letter, or a number, is not an option line", () => {
	const sent = sentWith("a. no\n1. yes\nA. one");

	assert.deepEqual(coveredBy(sent, "pre"), ["A. one"]);
});

test("a question with no options recorded is plain text under its bold first line", () => {
	const sent = messageOf(WITH_OPTIONS, []).toSend();

	assert.deepEqual(coveredBy(sent, "pre"), []);
	assert.deepEqual(coveredBy(sent, "bold").length, 1);
	assert.equal(sent.reply_markup, undefined);
});

test("a question whose text has no option line is plain text under its bold first line, and keeps its buttons", () => {
	const sent = sentWith("1. Which one?\nSay.", ["A"]);

	assert.deepEqual(coveredBy(sent, "bold").length, 1);
	assert.deepEqual(coveredBy(sent, "pre"), []);
	assert.equal(sent.reply_markup?.inline_keyboard[0]?.length, 1);
});

test("the button of the option whose line holds the star is green, and the others have no colour", () => {
	assert.deepEqual(greenButtons(messageOf(WITH_OPTIONS, OPTIONS)), ["A"]);
	const buttons = messageOf(WITH_OPTIONS, OPTIONS).toSend().reply_markup;
	assert.deepEqual(buttons?.inline_keyboard[0]?.[1], {
		text: "B",
		callback_data: "q:AP:1:1",
	});
});

test("two options holding the star are both green", () => {
	const text = "A. ⭐ one\nB. two\nC. ⭐ three";

	assert.deepEqual(greenButtons(messageOf(text, ["A", "B", "C"])), ["A", "C"]);
});

test("with no star on an option line the Z button is green", () => {
	const text = "A. one\nB. two\nZ. All my preferences (A).";

	assert.deepEqual(greenButtons(messageOf(text, OPTIONS)), ["Z"]);
});

test("with no star and no Z button none is green", () => {
	assert.deepEqual(greenButtons(messageOf("A. one\nB. two", ["A", "B"])), []);
});

test("a star on a line that is not an option line makes no button green", () => {
	const text = "1. ⭐ Which?\nA. one\nZ. All.";

	assert.deepEqual(greenButtons(messageOf(text, ["A", "Z"])), ["Z"]);
});

test("a change is the question with a blank line and the line that says what became of it, in italic", () => {
	const change = messageOf(WITH_OPTIONS, OPTIONS).toChange({
		message: 9,
		lastLine: "Answered at the terminal.",
	});

	assert.equal(change.message_id, 9);
	assert.ok(
		change.text.endsWith(`${WITH_OPTIONS}\n\nAnswered at the terminal.`),
	);
	assert.deepEqual(change.entities?.at(-1), {
		type: "italic",
		offset: change.text.length - "Answered at the terminal.".length,
		length: "Answered at the terminal.".length,
	});
	assert.deepEqual(change.reply_markup, { inline_keyboard: [] });
});

test("a change keeps the styles of the question", () => {
	const change = messageOf(WITH_OPTIONS, OPTIONS).toChange({
		message: 9,
		lastLine: "Closed.",
	});

	assert.deepEqual(
		change.entities?.filter(({ type }) => type === "pre").length,
		3,
	);
});

test("a change of a question with no options has no buttons key", () => {
	const change = messageOf("Which?", []).toChange({
		message: 9,
		lastLine: "x",
	});

	assert.equal("reply_markup" in change, false);
});

test("a text of 3,501 UTF-16 units is cut, its styles end at the cut, and the line for the rest is in italic", () => {
	const text = `A. ⭐ ${"x".repeat(3600)}`;

	const sent = sentWith(text);

	const rest = "The rest of the question is at the terminal.";
	assert.ok(sent.text.endsWith(`…\n${rest}`));
	assert.deepEqual(coveredBy(sent, "italic"), [rest]);
	const [pre = ""] = coveredBy(sent, "pre");
	assert.equal(pre.length, 3500);
	for (const { offset, length } of sent.entities ?? []) {
		assert.ok(offset + length <= sent.text.length);
	}
});

test("a text of 3,500 UTF-16 units is not cut", () => {
	const sent = sentWith(`A. ${"x".repeat(3497)}`);

	assert.deepEqual(coveredBy(sent, "italic"), []);
	assert.equal(coveredBy(sent, "pre")[0]?.length, 3500);
});
