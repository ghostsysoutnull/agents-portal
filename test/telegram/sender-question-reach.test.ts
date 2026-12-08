import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { whatHappened, whatHappenedIn } from "./message-text.ts";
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

// What a pass does with a question when Telegram is not reached or refuses,
// what is kept of it, and what the log and the Activity answer say.

const TOO_MANY = refused(429, "Too Many Requests: retry after 5");

const BAD_REQUEST = refused(400, "Bad Request: chat not found");

const NOT_MODIFIED = refused(
	400,
	"Bad Request: message is not modified: specified new message content and reply markup are exactly the same",
);

const NOT_READ =
	/^Telegram was not reached for AP: the answer could not be read \(HTTP 200\), after \d+ ms$/;

function telegramLines(scene: SenderScene): readonly string[] {
	return scene.loggedLines().filter((line) => line.includes("Telegram"));
}

// AP on at noon with session 2, which holds nothing, and the sessions 1 and
// 2 each with a question open: questions 1 and 2.
async function sceneWithTwoQuestions(
	context: TestContext,
): Promise<SenderScene> {
	const scene = await sceneWithTask(context);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.ask({ text: QUESTION, options: OPTIONS });
	await scene.ask({ session: 2, text: "Shall I go on?" });
	return scene;
}

for (const [what, reply] of [
	["not reached", "not json"],
	["refused with 429", TOO_MANY],
] as const) {
	test(`a question ${what} is sent by the next pass`, async (context) => {
		const scene = await sceneWithTask(context);
		await scene.ask({ text: QUESTION, options: OPTIONS });
		scene.replyWith(reply);
		await scene.pass();
		scene.replyAsSent();
		scene.forgetCalls();

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), [textOf(ASKS_ON_TASK)]);
	});

	test(`a change ${what} is tried again by the next pass`, async (context) => {
		const scene = await sceneWithQuestionSent(context);
		await scene.answerAtTerminal(1);
		scene.replyWith(reply);
		await scene.pass();
		scene.replyAsSent();
		scene.forgetCalls();

		await scene.pass();
		await scene.pass();

		assert.deepEqual(scene.methods(), ["editMessageText"]);
	});
}

test("two questions, the first not reached: the second gets no call in that pass", async (context) => {
	const scene = await sceneWithTwoQuestions(context);
	scene.replyWith("not json");

	await scene.pass();

	assert.deepEqual(scene.methods(), ["sendMessage"]);
});

test("two questions, the first refused: the second is still sent", async (context) => {
	const scene = await sceneWithTwoQuestions(context);
	scene.replyInTurnWith([BAD_REQUEST]);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		textOf(ASKS_ON_TASK),
		textOf("AP · session 2 asks", "Shall I go on?"),
	]);
});

test("the message for what happens not reached: the questions get no call in that pass", async (context) => {
	const scene = await sceneWithTask(context);
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.ask({ session: 2, text: QUESTION });
	scene.replyWith("not json");

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
	]);
});

test("the message for what happens refused with 429: the questions get no call in that pass", async (context) => {
	const scene = await sceneWithTask(context);
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.ask({ session: 2, text: QUESTION });
	scene.replyWith(TOO_MANY);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 2\n👋 took the lead"),
	]);
});

test("a question not reached sets the time since when Telegram is not reached, and logs it once", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.replyWith("not json");
	scene.portal.forgetLoggedLines();
	scene.portal.atMinute(1);

	await scene.pass();
	scene.portal.atMinute(2);
	await scene.pass();

	assert.equal(
		scene.portal.notReached().find("AP")?.toString(),
		"2026-12-04T12:01:00Z",
	);
	const lines = telegramLines(scene);
	assert.equal(lines.length, 1, lines.join("\n"));
	assert.match(lines[0] ?? "", NOT_READ);
});

test("a question answered after it was not reached takes the time away, and the log says Telegram is reached again", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.replyWith("not json");
	scene.portal.forgetLoggedLines();
	await scene.pass();
	scene.replyAsSent();

	await scene.pass();

	assert.equal(scene.portal.notReached().find("AP"), undefined);
	assert.equal(telegramLines(scene)[1], "Telegram is reached again for AP");
});

test("a question refused is logged, kept as refused and not sent again", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.portal.forgetLoggedLines();
	scene.replyWith(BAD_REQUEST);
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
	assert.deepEqual(telegramLines(scene), [
		"Telegram refused question 1 for AP: 400 Bad Request: chat not found",
	]);
	assert.deepEqual(scene.questionFile().read().get("AP")?.get(1), {
		bot: BOT,
		chat: CHAT,
		olderMessages: [],
		refused: true,
	});
});

test("a question refused after it was not reached takes the time away, and the log says Telegram is reached again", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.replyWith("not json");
	scene.portal.forgetLoggedLines();
	await scene.pass();
	scene.replyWith(BAD_REQUEST);

	await scene.pass();

	assert.equal(scene.portal.notReached().find("AP"), undefined);
	assert.deepEqual(telegramLines(scene).slice(1), [
		"Telegram is reached again for AP",
		"Telegram refused question 1 for AP: 400 Bad Request: chat not found",
	]);
});

test("a question refused and then closed: its message gets no call", async (context) => {
	const scene = await sceneWithTask(context);
	await scene.ask({ text: QUESTION, options: OPTIONS });
	scene.replyWith(BAD_REQUEST);
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
	await scene.answerAtTerminal(1);

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
});

for (const messageId of ["seven", 0]) {
	test(`a question answered with ${JSON.stringify(messageId)} as its message id counts as refused, with no line in the log: it is not sent again`, async (context) => {
		const scene = await sceneWithTask(context);
		await scene.ask({ text: QUESTION, options: OPTIONS });
		scene.portal.forgetLoggedLines();
		scene.replyWith(answered({ message_id: messageId }));
		await scene.pass();
		scene.replyAsSent();
		scene.forgetCalls();

		await scene.pass();

		assert.deepEqual(scene.methods(), []);
		assert.deepEqual(telegramLines(scene), []);
		assert.deepEqual(scene.questionFile().read().get("AP")?.get(1), {
			bot: BOT,
			chat: CHAT,
			olderMessages: [],
			refused: true,
		});
	});
}

test("a change refused is logged, kept as changed and not tried again", async (context) => {
	const scene = await sceneWithQuestionSent(context);
	await scene.answerAtTerminal(1);
	scene.portal.forgetLoggedLines();
	scene.replyWith(NOT_MODIFIED);
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();

	await scene.pass();

	assert.deepEqual(scene.methods(), []);
	assert.deepEqual(telegramLines(scene), [
		"Telegram refused the change of question 1 for AP: 400 Bad Request: message is not modified: specified new message content and reply markup are exactly the same",
	]);
	assert.deepEqual(scene.questionFile().read().get("AP")?.get(1), {
		bot: BOT,
		chat: CHAT,
		olderMessages: [],
		message: 77,
		changed: true,
	});
});

// AP and XY on, each with a lead at minute 1 to send, and question 1 of AP on
// AP-1 asked; the sender reads the API through one that fails at the path.
async function sceneFailingAt(
	context: TestContext,
	failingPath: string,
): Promise<SenderScene> {
	const scene = await sceneWithTask(context);
	await scene.turnOn("XY");
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.ask({ text: QUESTION, options: OPTIONS });
	const api = scene.portal.restApi();
	scene.makeSenderAnew({
		request: (path) =>
			path === failingPath
				? Promise.reject(new Error("It could not be read"))
				: api.request(path),
	});
	scene.portal.forgetLoggedLines();
	return scene;
}

for (const [what, failingPath] of [
	["the questions", "/projects/AP/questions"],
	["the work item's title", "/projects/AP/items/AP-1"],
] as const) {
	test(`a failed read of ${what} is the project's pass failing: logged, and the next project is still passed`, async (context) => {
		const scene = await sceneFailingAt(context, failingPath);

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), [
			whatHappened("Session 2\n👋 took the lead"),
			whatHappenedIn("XY", "Session 1\n👋 took the lead"),
		]);
		assert.deepEqual(telegramLines(scene), [
			"The pass for Telegram failed for AP: It could not be read",
		]);
	});

	test(`a failed read of ${what}: the message for what happens sent in that pass stays kept`, async (context) => {
		const scene = await sceneFailingAt(context, failingPath);
		await scene.pass();
		scene.forgetCalls();

		await scene.pass();

		assert.deepEqual(scene.sentTexts(), []);
	});
}
