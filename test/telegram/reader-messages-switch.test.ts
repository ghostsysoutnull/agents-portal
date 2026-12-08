import assert from "node:assert/strict";
import { test } from "node:test";
import { NOON_DATE, ReaderScene, typed } from "./reader-scene.ts";

// A message typed in the connected chat that is no reply counts only the open
// questions of projects whose switch is on, and was turned on no later than
// the second the message was written.

const NO_QUESTION_OPEN = "No question is open.";

const SECONDS_IN_A_MINUTE = 60;

// Telegram's date of a message written so many minutes after noon.
function dateAtMinute(minutes: number): number {
	return NOON_DATE + minutes * SECONDS_IN_A_MINUTE;
}

// Session 1 of XY, which asks its question 1 with the switch of XY never
// turned on.
async function askInXyWhileOff(scene: ReaderScene): Promise<void> {
	await scene.portal.post("/projects/XY/lead", { agent: "Claude Code" });
	await scene.sending.ask({ text: "Shall I?", options: ["Y", "N"] }, "XY");
}

// AP turned off at minute 1, and question 2 asked at minute 2 with the
// switch off, which closes question 1 as asked again.
async function withQuestionAskedWhileOff(
	scene: ReaderScene,
): Promise<ReaderScene> {
	scene.portal.atMinute(1);
	await scene.sending.turnOff();
	scene.portal.atMinute(2);
	await scene.sending.ask({ text: "And now?", options: ["A", "B"] });
	return scene;
}

test("a message that is no reply answers the question of the project that is on, not the one open in a project that is off", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await askInXyWhileOff(scene);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.equal((await scene.question(1, "AP")).answer, "A");
	assert.equal((await scene.question(1, "XY")).state, "open");
});

test("a message that is no reply, with a question open only in a project that is off, records nothing and the bot says no question is open", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.answerAtTerminal(1);
	await askInXyWhileOff(scene);
	scene.write(typed(1, "A"));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [NO_QUESTION_OPEN]);
	assert.equal((await scene.question(1, "XY")).state, "open");
});

test("a message typed while the switch was off, read after the turn on, answers no question asked while it was off", async (context) => {
	const scene = await withQuestionAskedWhileOff(
		await ReaderScene.withQuestionSent(context),
	);
	scene.write(typed(1, "A", { date: dateAtMinute(3) }));
	scene.portal.atMinute(4);
	await scene.sending.turnOn();

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [NO_QUESTION_OPEN]);
	assert.equal((await scene.question(2)).state, "open");
});

test("a message read while the switch is off after it was on answers no question asked while it is off", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.turnOn("XY");
	await withQuestionAskedWhileOff(scene);
	scene.write(typed(1, "A", { date: dateAtMinute(3) }));

	await scene.round();

	assert.deepEqual(scene.saidTexts(), [NO_QUESTION_OPEN]);
	assert.equal((await scene.question(2)).state, "open");
});

// The message is written in the second that starts 3 minutes after noon.
const TURNS_ON_BESIDE_THE_SECOND: ReadonlyArray<
	readonly [string, number, string]
> = [
	["1 ms before the start of", 179_999, "answered"],
	["at the start of", 180_000, "answered"],
	["1 ms after the start of", 180_001, "open"],
	["999 ms after the start of", 180_999, "open"],
];

for (const [when, milliseconds, state] of TURNS_ON_BESIDE_THE_SECOND) {
	test(`a switch turned on ${when} the message's second: the question asked while it was off is ${state}`, async (context) => {
		const scene = await withQuestionAskedWhileOff(
			await ReaderScene.withQuestionSent(context),
		);
		scene.write(typed(1, "A", { date: dateAtMinute(3) }));
		scene.portal.atTimeAfterNoon({ milliseconds });
		await scene.sending.turnOn();

		await scene.round();

		assert.equal((await scene.question(2)).state, state);
	});
}
