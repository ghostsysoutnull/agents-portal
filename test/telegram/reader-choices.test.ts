import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { ReaderScene, tap, typed } from "./reader-scene.ts";
import { refused } from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";

// A tap on an option of the rows changes the buttons in place and records
// nothing; Send answers with the choices; Z and a letter of one row answer at
// once.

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

// The scene's question was sent as this message.
const QUESTION_MESSAGE = 77;

const NO_QUESTION = "This button answers no question.";

const NOT_MARKED = "The choice was not marked. Tap it again.";

const NOT_MODIFIED =
	"Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message";

const TURNED_OFF = "Telegram was turned off for AP. Answer at the terminal.";

// Question 1 of AP, asked with the three numbered questions and no options,
// sent as message 77.
function withRowsSent(context: TestContext): Promise<ReaderScene> {
	return ReaderScene.withQuestionSent(context, { text: THREE_QUESTIONS });
}

async function eventCount(scene: ReaderScene): Promise<number> {
	const { body } = await scene.portal.get("/projects/AP/events");
	return body.events.length;
}

// The rows of THREE_QUESTIONS with 1B, 2B and no choice for 3 chosen.
const ROWS_OF_BB = {
	inline_keyboard: [
		[
			{ text: "1A", callback_data: "c:AP:1:AB-" },
			{ text: "✓ 1B", callback_data: "c:AP:1:BB-", style: "success" },
		],
		[
			{ text: "2A", callback_data: "c:AP:1:BA-" },
			{ text: "✓ 2B", callback_data: "c:AP:1:BB-", style: "success" },
		],
		[
			{ text: "3A", callback_data: "c:AP:1:BBA" },
			{ text: "3B", callback_data: "c:AP:1:BBB" },
		],
		[
			{ text: "Z", callback_data: "o:AP:1:Z" },
			{ text: "Send 1B, 2B", callback_data: "s:AP:1:BB-" },
		],
	],
};

test("a tap on an option changes the message's buttons to the choices it carries, then answers the tap with its id alone", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(tap(1, "c:AP:1:BB-"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), [
		{ chat_id: CHAT, message_id: QUESTION_MESSAGE, reply_markup: ROWS_OF_BB },
	]);
	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
	]);
	assert.deepEqual(
		scene.sending.methods().filter((method) => method !== "getUpdates"),
		["editMessageReplyMarkup", "answerCallbackQuery"],
	);
});

test("a tap on an option records nothing, and the question stays open", async (context) => {
	const scene = await withRowsSent(context);
	const eventsBefore = await eventCount(scene);
	scene.write(tap(1, "c:AP:1:BB-"));

	await scene.round();

	assert.equal(await eventCount(scene), eventsBefore);
	assert.equal((await scene.question(1)).state, "open");
});

test("a tap on the option chosen, refused as not modified, is answered with its id alone and logs nothing", async (context) => {
	const scene = await withRowsSent(context);
	scene.sending.replyToMethodWith(
		"editMessageReplyMarkup",
		refused(400, NOT_MODIFIED),
	);
	const linesBefore = scene.sending.loggedLines().length;
	scene.write(tap(1, "c:AP:1:AB-"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
	]);
	assert.equal(scene.sending.loggedLines().length, linesBefore);
});

test("a change of the buttons refused otherwise is logged as a reply not taken, and the tap says the choice was not marked", async (context) => {
	const scene = await withRowsSent(context);
	scene.sending.replyToMethodWith(
		"editMessageReplyMarkup",
		refused(400, "Bad Request: message to edit not found"),
	);
	scene.write(tap(5, "c:AP:1:BB-"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-5", text: NOT_MARKED },
	]);
	assert.equal(
		scene.sending.loggedLines().at(-1),
		"Telegram did not take the reply to update 5: refused, 400 Bad Request: message to edit not found",
	);
});

test("a change of the buttons not reached is logged with its reason, and neither call is made again", async (context) => {
	const scene = await withRowsSent(context);
	scene.sending.replyToMethodWith("editMessageReplyMarkup", "not json");
	scene.write(tap(5, "c:AP:1:BB-"));

	await scene.round();
	await scene.round();

	assert.equal(
		scene.sending.loggedLines().at(-1),
		"Telegram did not take the reply to update 5: not reached, the answer could not be read (HTTP 200)",
	);
	assert.equal(scene.bodiesOf("editMessageReplyMarkup").length, 1);
	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-5", text: NOT_MARKED },
	]);
});

test("two taps on options are two changes in the order given, the later one's choices last", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(tap(1, "c:AP:1:BB-"), tap(2, "c:AP:1:BBA"));

	await scene.round();

	assert.deepEqual(
		scene
			.bodiesOf("editMessageReplyMarkup")
			.map(
				({ reply_markup }) => reply_markup.inline_keyboard.at(-1).at(-1).text,
			),
		["Send 1B, 2B", "Send 1B, 2B, 3A"],
	);
});

test("Send with every question chosen answers with the choices in the order of the questions", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(tap(1, "s:AP:1:ABA"));

	await scene.round();

	const question = await scene.question(1);
	assert.equal(question.answer, "1A, 2B, 3A");
	assert.equal(question.where, "telegram");
	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
	]);
	assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), []);
});

test("Send while a question has no choice records nothing, and says which is the first missing", async (context) => {
	const scene = await withRowsSent(context);
	const eventsBefore = await eventCount(scene);
	scene.write(tap(1, "s:AP:1:-B-"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{
			callback_query_id: "tap-1",
			text: "Choose an option for question 1 first.",
		},
	]);
	assert.equal(await eventCount(scene), eventsBefore);
});

test("two taps on Send: the first is recorded, the second gets the last line", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(tap(1, "s:AP:1:ABA"), tap(2, "s:AP:1:BBB"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
		{ callback_query_id: "tap-2", text: "Answered on Telegram: 1A, 2B, 3A" },
	]);
});

test("Z of the rows answers Z at once, whatever is chosen", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(tap(1, "c:AP:1:BB-"), tap(2, "o:AP:1:Z"));

	await scene.round();

	assert.equal((await scene.question(1)).answer, "Z");
});

test("a typed reply answers as before, whatever is chosen", async (context) => {
	const scene = await withRowsSent(context);
	scene.write(
		tap(1, "c:AP:1:BB-"),
		typed(2, "1B, 2A, 3B", { replyTo: QUESTION_MESSAGE }),
	);

	await scene.round();

	assert.equal((await scene.question(1)).answer, "1B, 2A, 3B");
});

const NOT_OF_THE_ROWS = [
	["a letter other than Z", "o:AP:1:A"],
	["choices fewer than the questions", "c:AP:1:AB"],
	["choices more than the questions", "s:AP:1:ABAB"],
	["a letter that is no option of its question", "c:AP:1:ABZ"],
	["a letter no line has", "s:AP:1:ABC"],
	["a project not known", "c:ZZ:1:BB-"],
	["a question not known", "s:AP:9:ABA"],
] as const;

for (const [what, data] of NOT_OF_THE_ROWS) {
	test(`a tap with ${what} answers no question, and changes nothing`, async (context) => {
		const scene = await withRowsSent(context);
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: NO_QUESTION },
		]);
		assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), []);
		assert.equal((await scene.question(1)).state, "open");
	});
}

test("Z of the rows answers no question when the text has no option line Z", async (context) => {
	const text = THREE_QUESTIONS.replace("\nZ. All my preferences", "");
	const scene = await ReaderScene.withQuestionSent(context, { text });
	scene.write(tap(1, "o:AP:1:Z"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: NO_QUESTION },
	]);
});

for (const data of ["c:AP:1:BB-", "s:AP:1:-B-"]) {
	test(`a tap ${data} on a question answered at the terminal gets its last line, and changes nothing`, async (context) => {
		const scene = await withRowsSent(context);
		await scene.sending.answerAtTerminal(1);
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: "Answered at the terminal." },
		]);
		assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), []);
	});

	test(`a tap ${data} on a question whose switch is off gets the line of the switch, and changes nothing`, async (context) => {
		const scene = await withRowsSent(context);
		await scene.sending.turnOn("XY");
		await scene.sending.turnOff();
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: TURNED_OFF },
		]);
		assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), []);
	});
}

test("a tap on an option of a question whose message was changed answers no question, and changes no buttons", async (context) => {
	const scene = await withRowsSent(context);
	await scene.sending.turnOff();
	await scene.sending.pass();
	await scene.sending.turnOn();
	scene.write(tap(1, "c:AP:1:BB-"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: NO_QUESTION },
	]);
	assert.deepEqual(scene.bodiesOf("editMessageReplyMarkup"), []);
});

test("a button of an option the agent passed still answers with it, on a question whose text has rows", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context, {
		text: THREE_QUESTIONS,
		options: ["A", "B"],
	});
	scene.write(tap(1, "q:AP:1:1"));

	await scene.round();

	assert.equal((await scene.question(1)).answer, "B");
});

test("a letter of one row from the text answers with the letter at once", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context, {
		text: "Which?\nA. one\nB. two",
	});
	scene.write(tap(1, "o:AP:1:B"));

	await scene.round();

	assert.equal((await scene.question(1)).answer, "B");
});

test("a letter that no option line has answers no question", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context, {
		text: "Which?\nA. one\nB. two",
	});
	scene.write(tap(1, "o:AP:1:C"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: NO_QUESTION },
	]);
});

for (const data of ["o:AP:1:A", "c:AP:1:AB", "s:AP:1:AB"]) {
	test(`a tap ${data} on a question of one row as passed answers no question`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: NO_QUESTION },
		]);
	});
}

for (const data of ["c:AP:1:AB", "s:AP:1:AB"]) {
	test(`a tap ${data} on a question of one row from the text answers no question`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context, {
			text: "Which?\nA. one\nB. two",
		});
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: NO_QUESTION },
		]);
		assert.equal((await scene.question(1)).state, "open");
	});
}

test("the same question number in another project: a tap on an option changes that project's message", async (context) => {
	const scene = await withRowsSent(context);
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.sending.turnOn("XY");
	await scene.sending.ask({ text: THREE_QUESTIONS }, "XY");
	await scene.sending.pass();
	scene.sending.forgetCalls();
	scene.write(tap(1, "c:XY:1:BB-"));

	await scene.round();

	const [change] = scene.bodiesOf("editMessageReplyMarkup");
	assert.notEqual(change.message_id, QUESTION_MESSAGE);
	assert.equal(
		change.reply_markup.inline_keyboard[0][0].callback_data,
		"c:XY:1:AB-",
	);
});
