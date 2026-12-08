import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type TestContext, test } from "node:test";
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
import { answered, refused } from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";
import { BOT } from "./telegram-scene.ts";

// What a pass does with the message of an open question at a turn of the
// switch: a turn off takes its buttons off, and a turn on sends it again as
// a new message, with the older one kept beside it.

const NO_BUTTONS = { inline_keyboard: [] };

const TURNED_OFF = "Telegram was turned off for AP. Answer at the terminal.";

const OTHER_CHAT = 5151;

// The change of question 1's message, with its last line.
function changeOf(message: number, lastLine: string): object {
	return {
		chat_id: CHAT,
		message_id: message,
		text: `${textOf(ASKS_ON_TASK)}\n\n${lastLine}`,
		reply_markup: NO_BUTTONS,
	};
}

// The change of question 1's message at a turn off.
function turnedOffChange(message: number): object {
	return changeOf(message, TURNED_OFF);
}

function fileOf(scene: SenderScene): unknown {
	return JSON.parse(readFileSync(scene.questionFile().path(), "utf8"));
}

// As sceneWithQuestionSent, then AP turned off and passed: message 77 of
// question 1 lost its buttons.
async function sceneTurnedOff(context: TestContext): Promise<SenderScene> {
	const scene = await sceneWithQuestionSent(context);
	await scene.turnOff();
	await scene.pass();
	scene.forgetCalls();
	return scene;
}

// AP turned on, and a pass that sends question 1 again as the message
// given.
async function turnOnAndSendAs(
	scene: SenderScene,
	message: number,
): Promise<void> {
	await scene.turnOn();
	scene.replyToMethodWith("sendMessage", answered({ message_id: message }));
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
}

// Open, with the switch on

test("a turn on sends an open question changed at the turn off again, as a new message with its buttons and a sound", async (context) => {
	const scene = await sceneTurnedOff(context);
	await scene.turnOn();

	await scene.pass();

	assert.deepEqual(scene.methods(), ["sendMessage"]);
	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});

test("the question sent again is kept as its new message, with the older one beside it", async (context) => {
	const scene = await sceneTurnedOff(context);

	await turnOnAndSendAs(scene, 78);

	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: BOT, chat: CHAT, olderMessages: [77], message: 78 } },
	});
});

test("the question sent again is not sent again by the next passes", async (context) => {
	const scene = await sceneTurnedOff(context);
	await turnOnAndSendAs(scene, 78);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("a second turn off changes the newest message, and a second turn on keeps both older ones, oldest first", async (context) => {
	const scene = await sceneTurnedOff(context);
	await turnOnAndSendAs(scene, 78);
	await scene.turnOff();
	await scene.pass();
	assert.deepEqual(scene.edits(), [turnedOffChange(78)]);

	await turnOnAndSendAs(scene, 79);

	assert.deepEqual(fileOf(scene), {
		AP: {
			1: { bot: BOT, chat: CHAT, olderMessages: [77, 78], message: 79 },
		},
	});
});

const SETTLED_AFTER_SENT_AGAIN: ReadonlyArray<
	readonly [string, (scene: SenderScene) => Promise<unknown>, string]
> = [
	[
		"answered at the terminal",
		(scene) => scene.answerAtTerminal(1),
		"Answered at the terminal.",
	],
	[
		"answered on Telegram",
		async (scene) => scene.answerOnTelegram(1, "B"),
		"Answered on Telegram: B",
	],
	[
		"closed when its session asks again",
		(scene) => scene.ask({ text: "?" }),
		"Closed: session 1 asked again.",
	],
];

for (const [settled, settle, lastLine] of SETTLED_AFTER_SENT_AGAIN) {
	test(`a question sent again and then ${settled}: only its newest message is changed, and the older one stays kept`, async (context) => {
		const scene = await sceneTurnedOff(context);
		await turnOnAndSendAs(scene, 78);
		await settle(scene);

		await scene.pass();

		assert.deepEqual(scene.edits(), [changeOf(78, lastLine)]);
		assert.deepEqual(scene.questionFile().read().get("AP")?.get(1), {
			bot: BOT,
			chat: CHAT,
			olderMessages: [77],
			message: 78,
			changed: true,
		});
	});
}

test("a question sent again at a turn on that Telegram refuses is kept as refused with its older message, and not sent again", async (context) => {
	const scene = await sceneTurnedOff(context);
	await scene.turnOn();
	scene.replyToMethodWith("sendMessage", refused(400, "Bad Request: no"));
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: BOT, chat: CHAT, olderMessages: [77], refused: true } },
	});
});

test("a question refused stays unsent through a turn off and a turn on", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.replyWith(refused(400, "Bad Request: chat not found"));
	await scene.pass();
	scene.replyAsSent();
	await scene.turnOff();
	await scene.pass();
	await scene.turnOn();

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("another chat after the turn off: the question is sent to it with no older message, what was kept is replaced whole", async (context) => {
	const scene = await sceneTurnedOff(context);
	scene.connect({ chat: OTHER_CHAT });

	await turnOnAndSendAs(scene, 5);

	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: BOT, chat: OTHER_CHAT, message: 5 } },
	});
});

test("a new message at a turn on that does not reach Telegram is sent at the next pass", async (context) => {
	const scene = await sceneTurnedOff(context);
	await scene.turnOn();
	scene.replyWith("not json");
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		questionMessage(1, textOf(ASKS_ON_TASK)),
	]);
});

// Open, with the switch off

test("a turn off takes the buttons off an open question's message, with the line for the switch, and it stays open", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.turnOff();

	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText"]);
	assert.deepEqual(scene.edits(), [turnedOffChange(77)]);
	const { body } = await scene.portal.get("/projects/AP/questions");
	assert.equal(body.questions[0].state, "open");
});

test("the message changed at a turn off is kept as changed, and the next passes make no call", async (context) => {
	const scene = await sceneTurnedOff(context);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), []);
	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: BOT, chat: CHAT, message: 77, changed: true } },
	});
});

test("a change at a turn off that does not reach Telegram is tried again at the next pass", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.turnOff();
	scene.replyWith("not json");
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();

	await scene.pass();

	assert.deepEqual(scene.edits(), [turnedOffChange(77)]);
});

test("a question with no options changed at a turn off has no buttons to take away", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION });
	scene.replyToMethodWith("sendMessage", answered({ message_id: 77 }));
	await scene.pass();
	await scene.turnOff();

	await scene.pass();

	assert.deepEqual(scene.edits(), [
		{
			chat_id: CHAT,
			message_id: 77,
			text: `${textOf(ASKS_ON_TASK)}\n\n${TURNED_OFF}`,
		},
	]);
});

// Not open, after a change at a turn off

const SETTLINGS: ReadonlyArray<
	readonly [string, (scene: SenderScene) => Promise<unknown>]
> = [
	["answered at the terminal", (scene) => scene.answerAtTerminal(1)],
	["closed when its session asks again", (scene) => scene.ask({ text: "?" })],
];

for (const [settled, settle] of SETTLINGS) {
	test(`a message changed at a turn off keeps that line when its question is ${settled} afterwards`, async (context) => {
		const scene = await sceneTurnedOff(context);
		await settle(scene);

		await scene.pass();
		await scene.turnOn();
		await scene.pass();

		assert.deepEqual(scene.edits(), []);
	});
}
