import assert from "node:assert/strict";
import { test } from "node:test";
import { QuestionMessage } from "../../src/telegram/question-message.ts";
import type { InlineButton } from "../../src/telegram/telegram-api.ts";

// The buttons of a question's message are read from its text: rows for
// several numbered questions, one row of letters for its option lines, or
// else one row of the options the agent passed.

// Three numbered questions: the first and the second with a starred option,
// the third with none, and an option line Z.
const THREE_QUESTIONS = [
	"1. Which first?",
	"A. ⭐ The switch",
	"B. The messages",
	"2. Which colour?",
	"A. Green",
	"B. ⭐ Blue",
	"3. When?",
	"A. Now",
	"B. Later",
	"Z. All my preferences",
].join("\n");

function sentWith(
	text: string,
	options: readonly string[] = [],
): ReturnType<QuestionMessage["toSend"]> {
	return messageOf(text, options).toSend();
}

function messageOf(text: string, options: readonly string[]): QuestionMessage {
	return new QuestionMessage({
		project: "AP",
		question: { number: 4, session: 56, text, options },
	});
}

function rowsOf(text: string, options: readonly string[] = []) {
	return sentWith(text, options).reply_markup?.inline_keyboard ?? [];
}

function textsOf(text: string, options: readonly string[] = []): string[][] {
	return rowsOf(text, options).map((row) => row.map((button) => button.text));
}

function lastRowOf(text: string): readonly InlineButton[] {
	return rowsOf(text).at(-1) ?? [];
}

// A text of numbered questions, each with the letters given.
function numberedText(letterLists: readonly string[]): string {
	return letterLists
		.map((letters, index) =>
			[
				`${index + 1}. Which?`,
				...[...letters].map((letter) => `${letter}. x`),
			].join("\n"),
		)
		.join("\n");
}

test("several numbered questions get a row each, each button the number and the letter, and a last row with Z and Send", () => {
	assert.deepEqual(textsOf(THREE_QUESTIONS), [
		["✓ 1A", "1B"],
		["2A", "✓ 2B"],
		["3A", "3B"],
		["Z", "Send 1A, 2B"],
	]);
});

test("the rows' buttons carry the choices after their tap, and Send carries them as they stand", () => {
	assert.deepEqual(
		rowsOf(THREE_QUESTIONS).map((row) =>
			row.map((button) => button.callback_data),
		),
		[
			["c:AP:4:AB-", "c:AP:4:BB-"],
			["c:AP:4:AA-", "c:AP:4:AB-"],
			["c:AP:4:ABA", "c:AP:4:ABB"],
			["o:AP:4:Z", "s:AP:4:AB-"],
		],
	);
});

test("a chosen option is green, and the others, Z among them, have no style", () => {
	const styled = rowsOf(THREE_QUESTIONS)
		.flat()
		.filter((button) => button.style !== undefined)
		.map(({ text, style }) => [text, style]);

	assert.deepEqual(styled, [
		["✓ 1A", "success"],
		["✓ 2B", "success"],
	]);
});

test("Send is blue when every question has a choice, and reads them all", () => {
	const text = THREE_QUESTIONS.replace("A. Now", "A. ⭐ Now");

	assert.deepEqual(lastRowOf(text).at(-1), {
		text: "Send 1A, 2B, 3A",
		callback_data: "s:AP:4:ABA",
		style: "primary",
	});
});

test("with no starred option at all nothing is chosen, and Send reads Send alone", () => {
	const text = THREE_QUESTIONS.replaceAll("⭐ ", "");

	assert.deepEqual(lastRowOf(text).at(-1), {
		text: "Send",
		callback_data: "s:AP:4:---",
	});
});

test("with no starred option at all Z has no colour either", () => {
	const text = THREE_QUESTIONS.replaceAll("⭐ ", "");

	assert.deepEqual(lastRowOf(text)[0], {
		text: "Z",
		callback_data: "o:AP:4:Z",
	});
});

test("with the middle question not chosen Send names the others, and has no colour", () => {
	const text = THREE_QUESTIONS.replace("B. ⭐ Blue", "B. Blue").replace(
		"A. Now",
		"A. ⭐ Now",
	);

	assert.deepEqual(lastRowOf(text).at(-1), {
		text: "Send 1A, 3A",
		callback_data: "s:AP:4:A-A",
	});
});

test("an option line Z above the first numbered question still puts Z in the last row", () => {
	const text = "Z. All\n1. Which?\nA. x\n2. And?\nB. y";

	assert.deepEqual(textsOf(text), [["1A"], ["2B"], ["Z", "Send"]]);
});

test("with no option line Z the last row holds Send alone", () => {
	const text = THREE_QUESTIONS.replace("\nZ. All my preferences", "");

	assert.deepEqual(
		lastRowOf(text).map(({ text }) => text),
		["Send 1A, 2B"],
	);
});

test("the rows ignore the options the agent passed", () => {
	assert.deepEqual(
		textsOf(THREE_QUESTIONS, ["Z"]),
		textsOf(THREE_QUESTIONS, []),
	);
});

test("the rows stand in the order of the numbers as numbers, not of the text", () => {
	const text = "10. Last?\nA. x\n2. First?\nB. y";

	assert.deepEqual(textsOf(text), [["2B"], ["10A"], ["Send"]]);
});

test("two numbers that are the same as numbers stay in the order of the text, each as written", () => {
	const text = "01. One?\nA. x\n1. Again?\nB. y";

	assert.deepEqual(textsOf(text), [["01A"], ["1B"], ["Send"]]);
});

test("an option line belongs to the numbered line last seen above it, over lines between", () => {
	const text =
		"1. Which?\nSome words.\n\nA. x\nMore words.\nB. y\n2. And?\nC. z";

	assert.deepEqual(textsOf(text), [["1A", "1B"], ["2C"], ["Send"]]);
});

test("an option line above the first numbered question gets no button in the rows", () => {
	const text = "A. above\n1. Which?\nB. x\n2. And?\nC. y";

	assert.deepEqual(textsOf(text), [["1B"], ["2C"], ["Send"]]);
});

test("a letter on two lines of one question is one option, chosen when either line holds the star", () => {
	const text = "1. Which?\nA. x\nB. y\nA. ⭐ x again\n2. And?\nC. z";

	assert.deepEqual(textsOf(text)[0], ["✓ 1A", "1B"]);
});

test("the first of a question's options whose line holds the star is chosen, in the order of its options", () => {
	const text = "1. Which?\nB. y\nA. ⭐ x\nB. ⭐ y again\n2. And?\nC. z";

	assert.deepEqual(textsOf(text)[0], ["✓ 1B", "1A"]);
});

test("a star in one question does not choose the same letter in another", () => {
	const text = "1. Which?\nA. ⭐ x\n2. And?\nA. y\nB. z";

	assert.deepEqual(textsOf(text).slice(0, 2), [["✓ 1A"], ["2A", "2B"]]);
});

test("an indented numbered line and option line are read as the page reads them, and a lower-case letter is no option", () => {
	const text = "  1. Which?\n  A. x\n  a. no\n  2. And?\n  B. y";

	assert.deepEqual(textsOf(text), [["1A"], ["2B"], ["Send"]]);
});

test("8 numbered questions of 8 options each get rows", () => {
	const text = numberedText(Array(8).fill("ABCDEFGH"));

	const rows = textsOf(text);

	assert.equal(rows.length, 9);
	assert.equal(rows[7]?.length, 8);
});

test("9 numbered questions get the buttons the agent passed", () => {
	const text = numberedText(Array(9).fill("AB"));

	assert.deepEqual(textsOf(text, ["Z"]), [["Z"]]);
});

test("a numbered question with 9 options, among several, gets the buttons the agent passed", () => {
	const text = numberedText(["ABCDEFGHI", "AB"]);

	assert.deepEqual(textsOf(text, ["Z"]), [["Z"]]);
});

test("the longest data a button carries is 31 bytes", () => {
	const question = new QuestionMessage({
		project: "ABCDEFGHIJ",
		question: {
			number: 999_999_999,
			session: 1,
			text: numberedText(Array(8).fill("AB")),
			options: [],
		},
	}).toSend();

	const lengths = (question.reply_markup?.inline_keyboard ?? [])
		.flat()
		.map(({ callback_data }) => Buffer.byteLength(callback_data));

	assert.equal(Math.max(...lengths), 31);
});

test("the whole text is read for the rows, also when the message shows it cut", () => {
	const text = `1. Which?\nA. ${"x".repeat(3600)}\n2. And?\nB. y`;

	const sent = sentWith(text);

	assert.ok(!sent.text.includes("2. And?"));
	assert.deepEqual(
		(sent.reply_markup?.inline_keyboard ?? []).map((row) =>
			row.map((button) => button.text),
		),
		[["1A"], ["2B"], ["Send"]],
	);
});

test("one numbered question gets one row from its text, a button for each letter, whatever the agent passed", () => {
	const text = "1. Which?\nA. ⭐ x\nB. y\nZ. All";

	assert.deepEqual(rowsOf(text, ["Z"]), [
		[
			{ text: "A", callback_data: "o:AP:4:A", style: "success" },
			{ text: "B", callback_data: "o:AP:4:B" },
			{ text: "Z", callback_data: "o:AP:4:Z" },
		],
	]);
});

test("a text with no numbered question gets one row from its option lines, Z where it stands, green with no star", () => {
	const text = "Z. All\nA. x\nB. y";

	assert.deepEqual(rowsOf(text), [
		[
			{ text: "Z", callback_data: "o:AP:4:Z", style: "success" },
			{ text: "A", callback_data: "o:AP:4:A" },
			{ text: "B", callback_data: "o:AP:4:B" },
		],
	]);
});

test("a numbered question with Z alone under it is no numbered question: two such give one row", () => {
	const text = "1. Which?\nA. x\n2. And?\nZ. All";

	assert.deepEqual(textsOf(text), [["A", "Z"]]);
});

test("a letter on two lines of the one row is one button, green when either line holds the star", () => {
	const text = "A. x\nB. y\nA. ⭐ x again";

	assert.deepEqual(rowsOf(text), [
		[
			{ text: "A", callback_data: "o:AP:4:A", style: "success" },
			{ text: "B", callback_data: "o:AP:4:B" },
		],
	]);
});

test("one row of 8 letters is read from the text", () => {
	assert.deepEqual(
		textsOf("1. Which?\nA. a\nB. b\nC. c\nD. d\nE. e\nF. f\nG. g\nH. h"),
		[["A", "B", "C", "D", "E", "F", "G", "H"]],
	);
});

test("a text of 9 letters gets the buttons the agent passed, or none when it passed none", () => {
	const text = "A. a\nB. b\nC. c\nD. d\nE. e\nF. f\nG. g\nH. h\nZ. z";

	assert.deepEqual(textsOf(text, ["A", "Z"]), [["A", "Z"]]);
	assert.equal("reply_markup" in sentWith(text, []), false);
});

test("a text with no option line gets the options the agent passed, as before", () => {
	assert.deepEqual(rowsOf("Which?", ["Yes", "No"]), [
		[
			{ text: "Yes", callback_data: "q:AP:4:0" },
			{ text: "No", callback_data: "q:AP:4:1" },
		],
	]);
});

test("a text with no option line, asked with no options, has no buttons", () => {
	assert.equal("reply_markup" in sentWith("Which?"), false);
});

test("a change of a message with rows takes its buttons away", () => {
	const change = messageOf(THREE_QUESTIONS, []).toChange({
		message: 9,
		lastLine: "Answered on Telegram: 1A, 2B, 3A",
	});

	assert.deepEqual(change.reply_markup, { inline_keyboard: [] });
});

test("a change of a question asked with no options whose text has option lines takes its buttons away", () => {
	const change = messageOf("A. x\nB. y", []).toChange({
		message: 9,
		lastLine: "Answered at the terminal.",
	});

	assert.deepEqual(change.reply_markup, { inline_keyboard: [] });
});

test("a text that ends in a line break is read as the same text without it", () => {
	assert.deepEqual(textsOf(`${THREE_QUESTIONS}\n`), textsOf(THREE_QUESTIONS));
});

test("a text of white space alone gets the options the agent passed", () => {
	assert.deepEqual(textsOf("   \n  ", ["Yes"]), [["Yes"]]);
});
