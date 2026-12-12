import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneWithQuestionSent, sceneWithTask } from "./question-scenes.ts";

// A pass sends a question with the buttons its text gives it, and takes them
// away when it changes its message.

const TWO_QUESTIONS = "1. Which?\nA. ⭐ x\nB. y\n2. And?\nA. z\nZ. All";

const NO_BUTTONS = { inline_keyboard: [] };

test("a question with several numbered questions is sent with its rows, and rings", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: TWO_QUESTIONS, options: ["Z"] });

	await scene.pass();

	const [message] = scene.messages();
	assert.equal("disable_notification" in message, false);
	assert.deepEqual(message.reply_markup, {
		inline_keyboard: [
			[
				{ text: "✓ 1A", callback_data: "c:AP:1:A-", style: "success" },
				{ text: "1B", callback_data: "c:AP:1:B-" },
			],
			[{ text: "2A", callback_data: "c:AP:1:AA" }],
			[
				{ text: "Z", callback_data: "o:AP:1:Z" },
				{ text: "Send 1A", callback_data: "s:AP:1:A-" },
			],
		],
	});
});

test("a question asked with no options whose text has option lines is sent with a button for each letter", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: "Which?\nA. one\nB. two" });

	await scene.pass();

	const [message] = scene.messages();
	assert.deepEqual(message.reply_markup, {
		inline_keyboard: [
			[
				{ text: "A", callback_data: "o:AP:1:A" },
				{ text: "B", callback_data: "o:AP:1:B" },
			],
		],
	});
});

test("a question asked with no options whose text has option lines has them in grey blocks", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: "Which?\nA. one\nB. two" });

	await scene.pass();

	const [message] = scene.messagesWithEntities();
	assert.deepEqual(
		message.entities
			.filter(({ type }: { type: string }) => type === "pre")
			.map(({ offset, length }: { offset: number; length: number }) =>
				message.text.slice(offset, offset + length),
			),
		["A. one", "B. two"],
	);
});

test("the message of a question with rows loses its buttons once it is answered", async (context) => {
	const scene = await sceneWithQuestionSent(context, { text: TWO_QUESTIONS });
	await scene.answerAtTerminal(1);

	await scene.pass();

	const [edit] = scene.edits();
	assert.deepEqual(edit.reply_markup, NO_BUTTONS);
});

test("the message of a question asked with no options whose text has option lines loses its buttons at a turn off", async (context) => {
	const scene = await sceneWithQuestionSent(context, {
		text: "Which?\nA. one",
	});
	await scene.turnOff();

	await scene.pass();

	const [edit] = scene.edits();
	assert.deepEqual(edit.reply_markup, NO_BUTTONS);
});
