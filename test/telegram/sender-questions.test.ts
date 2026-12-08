import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections } from "../api/portal.ts";
import { whatHappened } from "./message-text.ts";
import {
	ASKS_ON_TASK,
	OPTIONS,
	QUESTION,
	questionMessage,
	sceneWithQuestionSent,
	sceneWithTask,
	textOf,
} from "./question-scenes.ts";
import type { SenderScene } from "./sender-scene.ts";
import { CHAT } from "./telegram-portal.ts";

// What a pass sends of a project's questions, and how it changes their
// messages once they are no longer open.

const NO_BUTTONS = { inline_keyboard: [] };

const ANSWERED_AT_TERMINAL = "Answered at the terminal.";

// The change of question 1, sent as message 77, with its last line.
function changeOfQuestion(lastLine: string): object {
	return {
		chat_id: CHAT,
		message_id: 77,
		text: `${textOf(ASKS_ON_TASK)}\n\n${lastLine}`,
		reply_markup: NO_BUTTONS,
	};
}

async function changeTextAfter(scene: SenderScene): Promise<string> {
	await scene.pass();
	const [edit] = scene.edits();
	return edit.text.split("\n").at(-1);
}

test("an open question is sent with its text and a button for each option, and rings", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});

test("eight options have the places 0 to 7 in their buttons, in one row", async (context) => {
	const scene = await sceneWithTask(context);
	const options = ["1", "2", "3", "4", "5", "6", "7", "8"];
	await scene.ask({ text: QUESTION, options });

	await scene.pass();

	const [message] = scene.messages();
	assert.deepEqual(message.reply_markup, {
		inline_keyboard: [
			options.map((option, place) => ({
				text: option,
				callback_data: `q:AP:1:${place}`,
			})),
		],
	});
});

test("a question with no options is sent with no buttons", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION });

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		{ chat_id: CHAT, text: textOf(ASKS_ON_TASK) },
	]);
});

test("a question of a session that holds no work item has no ', on'", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.ask({ session: 2, text: QUESTION });

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [textOf("AP · session 2 asks")]);
});

test("a question sent is not sent again by the next passes", async (context) => {
	const scene = await sceneWithQuestionSent(context);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("answered at the terminal: its message is changed once, with its last line and no buttons", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.answerAtTerminal(1);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText"]);
	assert.deepEqual(scene.edits(), [changeOfQuestion(ANSWERED_AT_TERMINAL)]);
});

test("the change of a question with no options has no buttons to take away", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION });
	await scene.pass();
	await scene.answerAtTerminal(1);

	await scene.pass();

	const [edit] = scene.edits();
	assert.equal("reply_markup" in edit, false);
	assert.equal(edit.text, `${textOf(ASKS_ON_TASK)}\n\n${ANSWERED_AT_TERMINAL}`);
});

test("closed when its session asked again: its last line says so", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.ask({ text: "And now?" });

	assert.equal(await changeTextAfter(scene), "Closed: session 1 asked again.");
});

test("closed when its session handed off: its last line says so", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());

	assert.equal(await changeTextAfter(scene), "Closed: session 1 handed off.");
});

test("a question whose session claims stays open, and its message keeps its buttons", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.portal.post("/projects/AP/items/AP-2/claim", { session: 1 });

	await scene.pass();

	const questions = await scene.portal.get("/projects/AP/questions");
	assert.equal(questions.body.questions[0].state, "open");
	assert.deepEqual(scene.methods(), []);
});

test("closed when its session was found dead: its last line says so", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.portal.atMinute(31);

	assert.equal(
		await changeTextAfter(scene),
		"Closed: session 1 was found dead. Answer at the terminal.",
	);
});

test("answered on Telegram: its last line has the answer", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.answerOnTelegram(1, "B");

	assert.equal(await changeTextAfter(scene), "Answered on Telegram: B");
});

test("answered on the page: its last line has the answer, quoted as an answer on Telegram is", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "\n  1A, 2B  \nmore",
	});

	assert.equal(await changeTextAfter(scene), "Answered on the page: 1A, 2B");
});

test("answered on the page: its message loses its buttons", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.portal.post("/projects/AP/questions/1/answer-on-page", {
		answer: "B",
	});

	await scene.pass();

	assert.deepEqual(scene.edits(), [
		changeOfQuestion("Answered on the page: B"),
	]);
});

test("answered on Telegram at more than 300 characters: the answer is cut to 300 and '…'", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.answerOnTelegram(1, "x".repeat(301));

	assert.equal(
		await changeTextAfter(scene),
		`Answered on Telegram: ${"x".repeat(300)}…`,
	);
});

test("answered on Telegram with an answer of 300 characters: it is not cut", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.answerOnTelegram(1, "x".repeat(300));

	assert.equal(
		await changeTextAfter(scene),
		`Answered on Telegram: ${"x".repeat(300)}`,
	);
});

test("answered on Telegram with a first line that is empty: the first line with words is quoted", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.answerOnTelegram(1, "\n   \nThe switch\nthen the messages");

	assert.equal(
		await changeTextAfter(scene),
		"Answered on Telegram: The switch",
	);
});

test("answered on Telegram with spaces around the answer: they are taken off", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.answerOnTelegram(1, "  \tThe switch  ");

	assert.equal(
		await changeTextAfter(scene),
		"Answered on Telegram: The switch",
	);
});

test("asked again: the first question is changed before the second is sent, in one pass", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.ask({ text: "And now?" });

	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText", "sendMessage"]);
	assert.deepEqual(scene.sentTexts(), [textOf(ASKS_ON_TASK, "And now?")]);
});

test("a message for what happens and a question in one pass: the message is sent first", async (context) => {
	const scene = await sceneWithTask(context);
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.ask({ session: 2, text: QUESTION, options: OPTIONS });

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
		textOf("AP · session 2 asks"),
	]);
});

test("answered with the switch off: the change is made though the switch is off, and nothing new is sent", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.turnOff();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText"]);
	assert.deepEqual(scene.edits(), [changeOfQuestion(ANSWERED_AT_TERMINAL)]);
});

test("a question closed before it was sent gets no call at all", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	await scene.answerAtTerminal(1);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("a question is sent however old it is: here, more than an hour", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	for (const minute of [25, 50, 75]) {
		scene.portal.atMinute(minute);
		await scene.portal.get("/projects/AP/questions?session=1");
	}

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});

test("a question asked with the switch off gets no call, and is sent at the first pass after the turn on", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.turnOff();
	await scene.ask({ text: QUESTION, options: OPTIONS });
	await scene.pass();
	assert.deepEqual(scene.methods(), []);

	await scene.turnOn();
	await scene.pass();

	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});

test("a question asked with no connection gets no call, and is sent at the first pass after the connect", async (context) => {
	const scene = await sceneWithTask(context);
	scene.disconnect();
	await scene.ask({ text: QUESTION, options: OPTIONS });
	await scene.pass();
	assert.deepEqual(scene.methods(), []);

	scene.connect();
	await scene.pass();

	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});
