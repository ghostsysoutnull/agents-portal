import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { ReaderScene, tap, typed } from "./reader-scene.ts";
import { answered } from "./stand-in-telegram.ts";

// A tap or a reply for an open question of a project whose switch is off
// answers nothing, and the bot says the line for the switch. The switch is
// read as it is when the portal reads the tap or the reply.

const TURNED_OFF = "Telegram was turned off for AP. Answer at the terminal.";

// Question 1 of the scene was sent as this message.
const QUESTION_MESSAGE = 77;

// As ReaderScene.withQuestionSent, with XY on so that the portal reads, and
// AP turned off.
async function sceneTurnedOff(context: TestContext): Promise<ReaderScene> {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.turnOn("XY");
	await scene.sending.turnOff();
	return scene;
}

async function eventCount(scene: ReaderScene): Promise<number> {
	const { body } = await scene.portal.get("/projects/AP/events");
	return body.events.length;
}

test("a tap for an open question whose switch is off answers nothing, and the bot says the line for the switch", async (context) => {
	const scene = await sceneTurnedOff(context);
	const eventsBefore = await eventCount(scene);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: TURNED_OFF },
	]);
	assert.equal((await scene.question(1)).state, "open");
	assert.equal(await eventCount(scene), eventsBefore);
});

test("a reply to the message of an open question whose switch is off answers nothing, and the bot says the line for the switch", async (context) => {
	const scene = await sceneTurnedOff(context);
	const eventsBefore = await eventCount(scene);
	scene.write(typed(1, "A", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [TURNED_OFF]);
	assert.equal((await scene.question(1)).state, "open");
	assert.equal(await eventCount(scene), eventsBefore);
});

test("a reply too long to an open question whose switch is off gets the line for the switch, not the length refusal", async (context) => {
	const scene = await sceneTurnedOff(context);
	scene.write(typed(1, "x".repeat(2345), { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [TURNED_OFF]);
});

test("a tap for a question answered at the terminal with the switch off gets its last line, not the line for the switch", async (context) => {
	const scene = await sceneTurnedOff(context);
	await scene.sending.answerAtTerminal(1);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: "Answered at the terminal." },
	]);
});

test("a reply to a question closed with the switch off gets its last line, not the line for the switch", async (context) => {
	const scene = await sceneTurnedOff(context);
	await scene.sending.ask({ text: "And now?" });
	scene.write(typed(1, "A", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), ["Closed: session 1 asked again."]);
});

test("a tap that names no option of a question whose switch is off answers no question", async (context) => {
	const scene = await sceneTurnedOff(context);
	scene.write(tap(1, "q:AP:1:5"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: "This button answers no question." },
	]);
});

test("a tap made while the switch was off and read after a turn on answers the question", async (context) => {
	const scene = await sceneTurnedOff(context);
	scene.write(tap(1, "q:AP:1:1"));
	await scene.sending.turnOn();

	await scene.round();

	const question = await scene.question(1);
	assert.equal(question.answer, "B");
	assert.equal(question.where, "telegram");
});

test("a reply made while the switch was off and read after a turn on answers the question", async (context) => {
	const scene = await sceneTurnedOff(context);
	scene.write(typed(1, "A", { replyTo: QUESTION_MESSAGE }));
	await scene.sending.turnOn();

	await scene.round();

	assert.equal((await scene.question(1)).answer, "A");
});

// A turn off and a pass change message 77, and a turn on and a pass send
// question 1 again as message 78.
async function sceneSentAgain(context: TestContext): Promise<ReaderScene> {
	const scene = await sceneTurnedOff(context);
	await scene.sending.pass();
	await scene.sending.turnOn();
	scene.sending.replyToMethodWith("sendMessage", answered({ message_id: 78 }));
	await scene.sending.pass();
	scene.sending.replyAsSent();
	scene.sending.forgetCalls();
	return scene;
}

for (const message of [QUESTION_MESSAGE, 78]) {
	test(`a reply to message ${message} of a question sent again, with the switch on, answers it`, async (context) => {
		const scene = await sceneSentAgain(context);
		scene.write(typed(1, "A", { replyTo: message }));

		await scene.round();

		assert.equal((await scene.question(1)).answer, "A");
		assert.deepEqual(scene.saidTexts(), []);
	});
}

test("a reply to an older message of a question whose switch is off again gets the line for the switch", async (context) => {
	const scene = await sceneSentAgain(context);
	await scene.sending.turnOff();
	scene.write(typed(1, "A", { replyTo: QUESTION_MESSAGE }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [TURNED_OFF]);
});
