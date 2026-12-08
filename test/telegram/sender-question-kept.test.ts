import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { type TestContext, test } from "node:test";
import { QuestionFile } from "../../src/telegram/question-file.ts";
import {
	ASKS_ON_TASK,
	OPTIONS,
	QUESTION,
	sceneWithQuestionSent,
	sceneWithTask,
	textOf,
} from "./question-scenes.ts";
import type { SenderScene } from "./sender-scene.ts";
import { answered, refused } from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";
import { BOT } from "./telegram-scene.ts";

// What the sender keeps of the questions it sent, in their file beside the
// record, and what a restart, another chat and another bot do with it.

const OTHER_CHAT = 5151;

const OTHER_BOT = "other_portal_bot";

// What is kept of question 1 of AP, sent as message 77.
const SENT_AS_77 = { bot: BOT, chat: CHAT, message: 77 };

function writeFileOf(scene: SenderScene, kept: object): void {
	writeFileSync(scene.questionFile().path(), JSON.stringify(kept));
}

function isTelegramLine(line: string): boolean {
	return line.includes("Telegram");
}

function fileOf(scene: SenderScene): unknown {
	return JSON.parse(readFileSync(scene.questionFile().path(), "utf8"));
}

test("the file is named after the record's file, beside it", () => {
	assert.equal(
		QuestionFile.besideRecord("/srv/data/portal.sqlite").path(),
		"/srv/data/portal.telegram-questions.json",
	);
});

test("a question sent is kept with its bot, its chat and its message", async (context) => {
	const scene = await sceneWithQuestionSent(context);

	assert.deepEqual(fileOf(scene), { AP: { 1: SENT_AS_77 } });
});

test("a question changed is kept as changed, with its message", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(fileOf(scene), {
		AP: { 1: { ...SENT_AS_77, changed: true } },
	});
});

test("the feed's file keeps nothing of the questions: its shape is as it was", async (context) => {
	const scene = await sceneWithQuestionSent(context);

	const feedFile = JSON.parse(readFileSync(scene.sentFile().path(), "utf8"));

	assert.deepEqual(Object.keys(feedFile), ["AP"]);
	assert.deepEqual(Object.keys(feedFile.AP), ["floor", "lastPass", "sent"]);
});

test("after a restart a question sent is not sent again, and its change is made", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.makeSenderAnew();
	await scene.pass();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText"]);
	assert.equal(scene.edits()[0].message_id, 77);
});

test("after a restart a question kept as changed gets no call", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.answerAtTerminal(1);
	await scene.pass();
	scene.forgetCalls();
	scene.makeSenderAnew();

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("an entry with changed false is read as not changed: its change is made", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	writeFileOf(scene, { AP: { 1: { ...SENT_AS_77, changed: false } } });
	scene.makeSenderAnew();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), ["editMessageText"]);
	assert.equal(scene.edits()[0].message_id, 77);
});

test("an entry written before the older messages were kept reads with none", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	writeFileOf(scene, { AP: { 1: SENT_AS_77 } });

	const kept = scene.questionFile().read().get("AP")?.get(1);

	assert.deepEqual(kept, { ...SENT_AS_77, olderMessages: [], changed: false });
});

test("after a restart the older messages are read, and each finds its question", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	writeFileOf(scene, {
		AP: { 1: { ...SENT_AS_77, olderMessages: [75, 76] } },
	});
	scene.makeSenderAnew();

	const found = [75, 76, 77].map((message) =>
		scene.keptQuestions().findByMessage({ bot: BOT, chat: CHAT }, message),
	);

	assert.deepEqual(found, [
		{ project: "AP", question: 1 },
		{ project: "AP", question: 1 },
		{ project: "AP", question: 1 },
	]);
});

test("an older message of another chat finds no question", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	writeFileOf(scene, { AP: { 1: { ...SENT_AS_77, olderMessages: [76] } } });
	scene.makeSenderAnew();

	const found = scene
		.keptQuestions()
		.findByMessage({ bot: BOT, chat: OTHER_CHAT }, 76);

	assert.equal(found, undefined);
});

// As sceneWithQuestionSent, then message 77 changed at a turn off, and the
// question sent again at a turn on, which Telegram refuses; then a restart.
async function sceneRefusedWhenSentAgain(
	context: TestContext,
): Promise<SenderScene> {
	const scene = await sceneWithQuestionSent(context);
	await scene.turnOff();
	await scene.pass();
	await scene.turnOn();
	scene.replyToMethodWith("sendMessage", refused(400, "Bad Request: no"));
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
	scene.makeSenderAnew();
	return scene;
}

test("a question refused when sent again is read back after a restart as refused, with its older message", async (context) => {
	const scene = await sceneRefusedWhenSentAgain(context);

	const kept = scene.questionFile().read().get("AP")?.get(1);

	assert.deepEqual(kept, {
		bot: BOT,
		chat: CHAT,
		olderMessages: [77],
		refused: true,
	});
});

test("a question refused when sent again is not sent again after a restart", async (context) => {
	const scene = await sceneRefusedWhenSentAgain(context);

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("a question refused when sent again is still found by its older message after a restart", async (context) => {
	const scene = await sceneRefusedWhenSentAgain(context);

	const found = scene
		.keptQuestions()
		.findByMessage({ bot: BOT, chat: CHAT }, 77);

	assert.deepEqual(found, { project: "AP", question: 1 });
});

const UNREADABLE: ReadonlyArray<readonly [string, (path: string) => void]> = [
	["missing", (path) => rmSync(path)],
	["not JSON", (path) => writeFileSync(path, "not JSON")],
	[
		"with an entry of the wrong shape",
		(path) =>
			writeFileSync(
				path,
				JSON.stringify({ AP: { 1: { bot: BOT, chat: CHAT } } }),
			),
	],
	[
		"with an entry with no bot",
		(path) =>
			writeFileSync(
				path,
				JSON.stringify({ AP: { 1: { chat: CHAT, message: 77 } } }),
			),
	],
	[
		"with a message that is not a whole number from 1",
		(path) =>
			writeFileSync(
				path,
				JSON.stringify({ AP: { 1: { ...SENT_AS_77, message: 0 } } }),
			),
	],
	[
		"with an older message that is not a whole number from 1",
		(path) =>
			writeFileSync(
				path,
				JSON.stringify({ AP: { 1: { ...SENT_AS_77, olderMessages: [0] } } }),
			),
	],
	[
		"with a question's number that is not a whole number from 1",
		(path) => writeFileSync(path, JSON.stringify({ AP: { one: SENT_AS_77 } })),
	],
];

for (const [what, spoil] of UNREADABLE) {
	test(`a file that is ${what} keeps nothing: an open question is sent again`, async (context) => {
		const scene = await sceneWithQuestionSent(context);
		spoil(scene.questionFile().path());
		scene.makeSenderAnew();

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), [textOf(ASKS_ON_TASK)]);
	});
}

test("a file that keeps nothing: the message of a question closed since is left as it is", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	writeFileSync(scene.questionFile().path(), "not JSON");
	scene.makeSenderAnew();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("a file that cannot be written: the question is sent once, and the log has its line once", async (context) => {
	const scene = await sceneWithTask(context);
	const path = scene.questionFile().path();
	mkdirSync(path);
	scene.makeSenderAnew();
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.portal.forgetLoggedLines();
	await scene.pass();
	await scene.answerAtTerminal(1);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.methods(), ["sendMessage", "editMessageText"]);
	assert.deepEqual(scene.loggedLines().filter(isTelegramLine), [
		`What was sent to Telegram of the questions could not be kept: ${path}`,
	]);
});

test("the chat changed: an open question is sent again, to the new chat", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.connect({ chat: OTHER_CHAT });

	await scene.pass();
	await scene.pass();

	assert.deepEqual(
		scene.messages().map(({ chat_id }) => chat_id),
		[OTHER_CHAT],
	);
});

test("the chat changed: a question closed that was sent to the old chat gets no call", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.connect({ chat: OTHER_CHAT });
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("the bot changed, the chat the same: an open question is sent anew", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.connect({ bot: OTHER_BOT });
	scene.replyInTurnWith([answered({ message_id: 5 })]);

	await scene.pass();
	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [textOf(ASKS_ON_TASK)]);
	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: OTHER_BOT, chat: CHAT, message: 5 } },
	});
});

test("the bot changed, the chat the same: a question closed that was sent through the old bot gets no call", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	scene.connect({ bot: OTHER_BOT });
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

test("two projects each with a question 1: each has its own message and its own entry", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.turnOn("XY");
	await scene.ask({ text: QUESTION });
	await scene.ask({ text: "Shall I go on?" }, "XY");
	scene.replyInTurnWith([
		answered({ message_id: 10 }),
		answered({ message_id: 20 }),
	]);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		textOf(ASKS_ON_TASK),
		textOf("XY · session 1 asks", "Shall I go on?"),
	]);
	assert.deepEqual(fileOf(scene), {
		AP: { 1: { bot: BOT, chat: CHAT, message: 10 } },
		XY: { 1: { bot: BOT, chat: CHAT, message: 20 } },
	});
});
