import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffSections } from "../api/portal.ts";
import { ReaderScene, tap } from "./reader-scene.ts";

// A tap on a question's button answers the question with the button's
// option, and the bot answers the tap.

const LONG_ANSWER = "x".repeat(300);

test("a tap on an open question's second button answers it with B, on Telegram", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, "q:AP:1:1"));

	await scene.round();

	const question = await scene.question(1);
	assert.equal(question.state, "answered");
	assert.equal(question.answer, "B");
	assert.equal(question.where, "telegram");
});

test("a tap that is recorded is answered with its id alone", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
	]);
});

test("a tap recorded is an answer of no session: no session event follows it", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	const { body } = await scene.portal.get("/projects/AP/events");
	assert.deepEqual(body.events.at(-1).actor, { kind: "api" });
	assert.equal(body.events.at(-1).kind, "question-answered");
});

test("a tap from another account gets no call and answers nothing", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, "q:AP:1:0", 999));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), []);
	assert.equal((await scene.question(1)).state, "open");
});

test("a tap on a question answered at the terminal gets its last line, and changes nothing", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: "Answered at the terminal." },
	]);
	assert.equal((await scene.question(1)).answer, "B");
});

test("a tap on a question closed by a handoff gets its last line", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.portal.post("/projects/AP/sessions/1/handoff", handoffSections());
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: "Closed: session 1 handed off." },
	]);
});

test("a second tap after the first answered gets the first's answer as its last line", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, "q:AP:1:1"), tap(2, "q:AP:1:0"));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1" },
		{ callback_query_id: "tap-2", text: "Answered on Telegram: B" },
	]);
	assert.equal((await scene.question(1)).answer, "B");
});

const NO_QUESTION_DATA = [
	"q:AP:0:1",
	"q:AP:01:1",
	"q:ap:1:1",
	"q:AP:1:8",
	"q:AP:1:1:1",
	"q:AP:1:",
	"x:AP:1:1",
	"",
	"q:ZZ:1:0",
	"q:AP:9:0",
	"q:AP:1:2",
];

for (const data of NO_QUESTION_DATA) {
	test(`a tap with the data ${JSON.stringify(data)} answers no question`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		scene.write(tap(1, data));

		await scene.round();

		assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
			{ callback_query_id: "tap-1", text: "This button answers no question." },
		]);
		assert.equal((await scene.question(1)).state, "open");
	});
}

test("a tap with no data answers no question", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(1, undefined));

	await scene.round();

	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-1", text: "This button answers no question." },
	]);
});

test("a tap on the last of 8 options, at place 7, answers with it", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	const options = ["A", "B", "C", "D", "E", "F", "G", "H"];
	await scene.sending.ask({ text: "Which?", options });
	scene.write(tap(1, "q:AP:2:7"));

	await scene.round();

	assert.equal((await scene.question(2)).answer, "H");
});

test("the same question number in another project: the tap answers that project's", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.sending.turnOn("XY");
	await scene.sending.ask({ text: "Shall I?", options: ["Y", "N"] }, "XY");
	scene.write(tap(1, "q:XY:1:1"));

	await scene.round();

	assert.equal((await scene.question(1, "XY")).answer, "N");
	assert.equal((await scene.question(1, "AP")).state, "open");
});

test("a last line of 200 characters is shown whole", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	const line = `Answered on Telegram: ${"x".repeat(178)}`;
	scene.sending.answerOnTelegram(1, "x".repeat(178));
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.equal(line.length, 200);
	assert.equal(scene.bodiesOf("answerCallbackQuery")[0]?.text, line);
});

test("a last line of 201 characters is cut to its first 199 and …", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.answerOnTelegram(1, "x".repeat(179));
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.equal(
		scene.bodiesOf("answerCallbackQuery")[0]?.text,
		`Answered on Telegram: ${"x".repeat(177)}…`,
	);
});

test("the longest last line, with an answer of 300, is cut to 200", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.answerOnTelegram(1, LONG_ANSWER);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	const text: string = scene.bodiesOf("answerCallbackQuery")[0]?.text;
	assert.equal(text.length, 200);
	assert.ok(text.endsWith("x…"));
});

test("a cut that would split a pair keeps 198 characters before the …", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.answerOnTelegram(1, `${"x".repeat(176)}😀x`);
	scene.write(tap(1, "q:AP:1:0"));

	await scene.round();

	assert.equal(
		scene.bodiesOf("answerCallbackQuery")[0]?.text,
		`Answered on Telegram: ${"x".repeat(176)}…`,
	);
});
