import assert from "node:assert/strict";
import { test } from "node:test";
import { NOON_DATE, ReaderScene, typed } from "./reader-scene.ts";
import { answered, refused } from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";

// A message typed in the connected chat answers a question: the one whose
// message it replies to, or the one open when it is no reply.

// Question 1 of the scene was sent as this message.
const QUESTION_MESSAGE = 77;

const REPLY_TO_A_QUESTION = "Reply to the message of the question you answer.";

const NO_QUESTION_OPEN = "No question is open.";

// Session 1 of XY, which asks its question 1 with the switch of XY on.
async function askInXy(scene: ReaderScene): Promise<void> {
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.sending.turnOn("XY");
	await scene.sending.ask({ text: "Shall I?", options: ["Y", "N"] }, "XY");
}

test("a reply to a question's message answers it with the text as typed", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	const text = "  B, and then C\n";
	scene.write(typed(1, text, { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	const question = await scene.question(1);
	assert.equal(question.answer, text);
	assert.equal(question.where, "telegram");
});

test("an answer recorded gets no message from the bot", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "B", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("sendMessage"), []);
});

test("a reply to another message records nothing, and the bot says to reply to the question's", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "B", { replyTo: 12 }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [REPLY_TO_A_QUESTION]);
	assert.equal((await scene.question(1)).state, "open");
});

test("what the bot says is sent silently to the chat, with no buttons", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "B", { replyTo: 12 }));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("sendMessage"), [
		{ chat_id: CHAT, text: REPLY_TO_A_QUESTION, disable_notification: true },
	]);
});

test("a reply to the message of a question answered at the terminal, changed since, gets its last line", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	await scene.sending.pass();
	scene.write(typed(1, "A", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), ["Answered at the terminal."]);
	assert.equal((await scene.question(1)).answer, "B");
});

test("a reply to a question's message kept for another bot, in the same chat, is a reply to another message", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.connect({ bot: "other_bot" });
	scene.write(typed(1, "B", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [REPLY_TO_A_QUESTION]);
});

test("a reply to a question's message kept for another chat, through the same bot, is a reply to another message", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.connect({ chat: 5151 });
	scene.write(typed(1, "B", { replyTo: QUESTION_MESSAGE, chat: 5151 }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [REPLY_TO_A_QUESTION]);
});

test("the same question number in another project: a reply to its message answers that project's", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await askInXy(scene);
	scene.sending.replyToMethodWith("sendMessage", answered({ message_id: 88 }));
	await scene.sending.pass();
	scene.sending.replyAsSent();
	scene.write(typed(1, "N", { replyTo: 88 }));

	await scene.round();

	assert.equal((await scene.question(1, "XY")).answer, "N");
	assert.equal((await scene.question(1, "AP")).state, "open");
});

const NO_ANSWERS: ReadonlyArray<readonly [string, object]> = [
	["a message from another chat", typed(1, "B", { chat: 999 })],
	["a text that starts with /", typed(1, "/start")],
	["a text of white space alone", typed(1, " \n\t")],
	["a reply that starts with /", typed(1, "/menu", { replyTo: 77 })],
];

for (const [name, update] of NO_ANSWERS) {
	test(`${name} gets no call and answers nothing`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		scene.write(update as ReturnType<typeof typed>);

		await scene.round();

		assert.deepEqual(scene.bodiesOf("sendMessage"), []);
		assert.equal((await scene.question(1)).state, "open");
	});
}

test("a message with no text, such as a picture, gets no call and answers nothing", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	const picture = typed(1, "");
	const { text: _, ...message } = picture.message as Record<string, unknown>;
	scene.write({ update_id: 1, message: { ...message, photo: [] } });

	await scene.round();

	assert.deepEqual(scene.bodiesOf("sendMessage"), []);
	assert.equal((await scene.question(1)).state, "open");
});

test("a message that is no reply, with one question open, answers it", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.equal((await scene.question(1)).answer, "A");
	assert.deepEqual(scene.bodiesOf("sendMessage"), []);
});

test("a message that is no reply, with no question open, records nothing and the bot says so", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [NO_QUESTION_OPEN]);
	assert.equal((await scene.question(1)).answer, "B");
});

test("a message that is no reply, with two questions open in two projects, answers neither", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await askInXy(scene);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [
		"2 questions are open. Reply to the message of the one you answer.",
	]);
	assert.equal((await scene.question(1, "AP")).state, "open");
	assert.equal((await scene.question(1, "XY")).state, "open");
});

test("a question whose message Telegram refused is counted as open", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await askInXy(scene);
	scene.sending.replyToMethodWith("sendMessage", refused(400, "Bad Request"));
	await scene.sending.pass();
	scene.sending.replyAsSent();
	scene.sending.forgetCalls();
	scene.write(typed(1, "A"));

	await scene.round();

	assert.match(scene.saidTexts()[0] ?? "", /^2 questions are open/);
});

test("a question asked after the message was written is not counted", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	scene.portal.atMinute(5);
	await scene.sending.ask({ text: "And now?", options: ["A", "B"] });
	scene.write(typed(1, "A", { date: NOON_DATE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [NO_QUESTION_OPEN]);
	assert.equal((await scene.question(2)).state, "open");
});

const ASKED_IN_THE_SECOND: ReadonlyArray<readonly [number, string]> = [
	[0, "answered"],
	[999, "answered"],
	[1000, "open"],
];

for (const [milliseconds, state] of ASKED_IN_THE_SECOND) {
	test(`a question asked ${milliseconds} ms after the second of the message's date is ${state}`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		await scene.sending.answerAtTerminal(1);
		scene.portal.atTimeAfterNoon({ milliseconds });
		await scene.sending.ask({ text: "And now?", options: ["A", "B"] });
		scene.write(typed(1, "A", { date: NOON_DATE }));

		await scene.round();

		assert.equal((await scene.question(2)).state, state);
	});
}

test("an answer too long for an open question records nothing, and the bot says the record's refusal", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "x".repeat(2345), { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [
		"The answer is 2,345 characters long and the limit is 2,000: shorten it.",
	]);
	assert.equal((await scene.question(1)).state, "open");
});

test("an answer of 2,000 characters is recorded", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(1, "x".repeat(2000), { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.equal((await scene.question(1)).state, "answered");
});

test("an answer too long for a question no longer open gets the question's last line", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	scene.write(typed(1, "x".repeat(2345), { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), ["Answered at the terminal."]);
});

test("a tap and then a reply to the same question: the reply gets the tap's answer as its last line", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.answerOnTelegram(1, "A");
	scene.write(typed(1, "B", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), ["Answered on Telegram: A"]);
});

// Adds so many sessions of AP after session 1, each with its question open,
// as events added to the log: asking through the record reads every question
// before each new one.
function askInManySessions(scene: ReaderScene, sessions: number): void {
	const { log } = scene.sending.record();
	for (let session = 2; session < 2 + sessions; session += 1) {
		const actor = { kind: "session", session } as const;
		log.add({
			project: "AP",
			actor,
			kind: "session-started",
			details: { agent: "Claude Code" },
		});
		log.add({
			project: "AP",
			actor,
			kind: "question-asked",
			details: { question: session, text: "Which?", options: [] },
		});
	}
}

test("with 1,001 questions open, the count has its thousands separated", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	askInManySessions(scene, 1000);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [
		"1,001 questions are open. Reply to the message of the one you answer.",
	]);
});
