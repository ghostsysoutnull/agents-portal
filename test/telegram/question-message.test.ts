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

// WITH_OPTIONS as it is sent: a blank line after the question's line.
const WITH_OPTIONS_SENT = WITH_OPTIONS.replace("?\nA.", "?\n\nA.");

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

test("the first line of a question of a session with no name has the work item's id in monospace and nothing in bold", () => {
	const sent = sentWith(WITH_OPTIONS);

	assert.deepEqual(coveredBy(sent, "code").slice(0, 1), ["AP-192"]);
	assert.deepEqual(coveredBy(sent, "bold").slice(0, 1), ["1. What next?"]);
	assert.ok(
		sent.text.startsWith("AP · session 56 asks, on AP-192 (The Telegram look)"),
	);
});

test("a question with no work item and no session name has a first line with no style", () => {
	const sent = new QuestionMessage({
		project: "AP",
		question: questionOf(WITH_OPTIONS, OPTIONS),
	}).toSend();

	assert.ok(sent.text.startsWith("AP · session 56 asks\n\n"));
	assert.deepEqual(coveredBy(sent, "code"), []);
	assert.equal(coveredBy(sent, "bold")[0], "1. What next?");
});

test("each option line is a grey block of code of its own, and a numbered line is bold", () => {
	const sent = sentWith(WITH_OPTIONS);

	assert.deepEqual(coveredBy(sent, "pre"), [
		"A. ⭐ The first.",
		"B. The second.",
		"Z. All my preferences (A).",
	]);
	assert.deepEqual(coveredBy(sent, "bold"), ["1. What next?"]);
});

test("the options that follow each other are one line break apart, and the question's line has a blank line after it", () => {
	const { text } = sentWith(WITH_OPTIONS);

	assert.ok(
		text.endsWith(
			"What next?\n\nA. ⭐ The first.\nB. The second.\nZ. All my preferences (A).",
		),
	);
});

test("a blank line above an option line gets no second blank line", () => {
	const { text } = sentWith("Which?\n\nA. one");

	assert.ok(text.endsWith("Which?\n\nA. one"));
});

test("a line between two options that is not an option line has a blank line only when an option follows it", () => {
	const { text } = sentWith("A. one\nNote.\nB. two\nEnd.");

	assert.ok(text.endsWith("A. one\nNote.\n\nB. two\nEnd."));
});

test("the words are the question's, with a blank line added above the options", () => {
	assert.equal(
		sentWith(WITH_OPTIONS).text,
		`AP · session 56 asks, on AP-192 (The Telegram look)\n\n${WITH_OPTIONS_SENT}`,
	);
});

test("an indented option line and a numbered line with leading space are told as the page tells them", () => {
	const sent = sentWith("  3. Which?\n  A. one\nA.two");

	assert.deepEqual(coveredBy(sent, "pre"), ["  A. one"]);
	assert.deepEqual(coveredBy(sent, "bold"), ["  3. Which?"]);
});

test("a lower-case letter, or a number, is not an option line", () => {
	const sent = sentWith("a. no\n1. yes\nA. one");

	assert.deepEqual(coveredBy(sent, "pre"), ["A. one"]);
});

test("a question with no options recorded has its option lines in grey blocks and its numbered line in bold, as one with options", () => {
	const sent = messageOf(WITH_OPTIONS, []).toSend();

	assert.deepEqual(
		coveredBy(sent, "pre"),
		coveredBy(sentWith(WITH_OPTIONS), "pre"),
	);
	assert.deepEqual(coveredBy(sent, "bold"), ["1. What next?"]);
});

test("a question whose text has no option line is plain text under its first line, and keeps its buttons", () => {
	const sent = sentWith("1. Which one?\nSay.", ["A"]);

	assert.deepEqual(coveredBy(sent, "bold"), []);
	assert.deepEqual(coveredBy(sent, "pre"), []);
	assert.equal(sent.reply_markup?.inline_keyboard[0]?.length, 1);
});

test("the button of the option whose line holds the star is green, and the others have no colour", () => {
	assert.deepEqual(greenButtons(messageOf(WITH_OPTIONS, OPTIONS)), ["A"]);
	const buttons = messageOf(WITH_OPTIONS, OPTIONS).toSend().reply_markup;
	assert.deepEqual(buttons?.inline_keyboard[0]?.[1], {
		text: "B",
		callback_data: "o:AP:1:B",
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
		change.text.endsWith(`${WITH_OPTIONS_SENT}\n\nAnswered at the terminal.`),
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
	const [block = ""] = coveredBy(sent, "pre");
	assert.equal(block.length, 3501);
	for (const { offset, length } of sent.entities ?? []) {
		assert.ok(offset + length <= sent.text.length);
	}
});

test("a text of 3,500 UTF-16 units is not cut", () => {
	const sent = sentWith(`A. ${"x".repeat(3497)}`);

	assert.deepEqual(coveredBy(sent, "italic"), []);
	assert.equal(coveredBy(sent, "pre")[0]?.length, 3500);
});

test("a question of 3,500 UTF-16 units is not cut though the blank line added above its option makes the text longer", () => {
	const text = `Which?\nA. ${"x".repeat(3490)}`;
	assert.equal(text.length, 3500);

	const sent = sentWith(text);

	assert.deepEqual(coveredBy(sent, "italic"), []);
	assert.ok(sent.text.endsWith(`Which?\n\nA. ${"x".repeat(3490)}`));
});

test("a question of 3,501 units is cut to its first 3,500, the blank line added on top, and the rest line is in italic", () => {
	const text = `Which?\nA. ${"x".repeat(3491)}`;

	const sent = sentWith(text);

	const rest = "The rest of the question is at the terminal.";
	assert.ok(sent.text.endsWith(`Which?\n\nA. ${"x".repeat(3490)}…\n${rest}`));
	assert.deepEqual(coveredBy(sent, "italic"), [rest]);
	for (const { offset, length } of sent.entities ?? []) {
		assert.ok(offset + length <= sent.text.length);
	}
});

test("an emoji before an option line leaves the offsets of the grey block right", () => {
	const sent = sentWith("🙂 Which?\nA. one");

	assert.deepEqual(coveredBy(sent, "pre"), ["A. one"]);
	assert.deepEqual(coveredBy(sent, "bold"), []);
	assert.ok(sent.text.endsWith("🙂 Which?\n\nA. one"));
});

test("a cut that would fall inside an emoji keeps one unit fewer, and no style runs past the end", () => {
	const text = `A. ${"x".repeat(3496)}🙂🙂`;
	assert.equal(text.length, 3503);

	const sent = sentWith(text);

	assert.deepEqual(coveredBy(sent, "pre"), [`A. ${"x".repeat(3496)}…`]);
	for (const { offset, length } of sent.entities ?? []) {
		assert.ok(offset + length <= sent.text.length);
	}
});

test("the first line writes the session's name after its number in quotation marks, and only the name is bold", () => {
	const sent = new QuestionMessage({
		project: "AP",
		question: {
			...questionOf("Which?", []),
			sessionName: "telegram formatting",
		},
		item: ITEM,
	}).toSend();

	assert.ok(
		sent.text.startsWith(
			'AP · session 56 "telegram formatting" asks, on AP-192 (The Telegram look)',
		),
	);
	assert.deepEqual(coveredBy(sent, "bold"), ["telegram formatting"]);
	assert.deepEqual(coveredBy(sent, "code"), ["AP-192"]);
});

test("the entities of a sent question are in the order of their offsets", () => {
	const sent = new QuestionMessage({
		project: "AP",
		question: {
			...questionOf(WITH_OPTIONS, OPTIONS),
			sessionName: "telegram formatting",
		},
		item: ITEM,
	}).toSend();

	const offsets = (sent.entities ?? []).map(({ offset }) => offset);
	assert.ok(offsets.length > 3);
	assert.deepEqual(
		offsets,
		offsets.toSorted((one, other) => one - other),
	);
});

// The first line of a question of a session with the name given, and the text
// the bold covers in it.
function namedFirstLine(
	sessionName: string,
	item: NamedItem = ITEM,
): { readonly sent: ReturnType<typeof sentWith>; readonly bold: string[] } {
	const sent = new QuestionMessage({
		project: "AP",
		question: { ...questionOf("Which?", []), sessionName },
		item,
	}).toSend();
	return { sent, bold: coveredBy(sent, "bold") };
}

test("a session name with emoji is bold alone, counted in UTF-16 units", () => {
	const name = "🙂 emoji 🙂";

	const { sent, bold } = namedFirstLine(name);

	assert.deepEqual(bold, [name]);
	assert.equal(name.length, 11);
	const [entity] = sent.entities ?? [];
	assert.equal(entity?.length, 11);
	assert.equal(entity?.offset, `AP · session 56 "`.length);
});

for (const name of ["asks", "AP", "on", "56"]) {
	test(`a session name that is the word ${name}, found elsewhere in the first line, is bold at its own place`, () => {
		const { sent, bold } = namedFirstLine(name, {
			id: "AP-192",
			title: `${name} asks on AP ${name}`,
		});

		assert.deepEqual(bold, [name]);
		assert.equal(sent.entities?.[0]?.offset, `AP · session 56 "`.length);
		assert.equal(coveredBy(sent, "code")[0], "AP-192");
	});
}

test("a line of spaces alone right above an option line gets no blank line added", () => {
	const { text } = sentWith("Which?\n   \nA. one");

	assert.ok(text.endsWith("Which?\n   \nA. one"));
});
