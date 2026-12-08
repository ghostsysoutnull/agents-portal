import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { ReaderScene, tap, typed } from "./reader-scene.ts";
import { refused, type TelegramReply } from "./stand-in-telegram.ts";
import { BOT } from "./telegram-scene.ts";

// A round of the reader: when it calls Telegram, what it asks for, what it
// keeps of the updates it handled, and what it logs when a call fails.

const ALLOWED_UPDATES = ["message", "callback_query"];

// Long enough for the call to reach the stand-in.
const HELD_MS = 20;
// Far less than the 60 s the call is given.
const AT_ONCE_MS = 1_000;

const NOT_REACHED: TelegramReply = "not json";

const CONFLICT = refused(
	409,
	"Conflict: terminated by other getUpdates request; make sure that only one bot instance is running",
);

function readingCalls(scene: ReaderScene) {
	return scene.bodiesOf("getUpdates");
}

// The lines the reader logged, without the clock time, apart from the
// lines of the setup.
function readerLines(scene: ReaderScene): readonly string[] {
	return scene.sending
		.loggedLines()
		.filter((line) => !line.startsWith("POST ") && !line.startsWith("GET "));
}

test("connected and on: one call, held for 50 s, for messages and taps, with no offset", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);

	await scene.round();

	assert.deepEqual(readingCalls(scene), [
		{ timeout: 50, allowed_updates: ALLOWED_UPDATES },
	]);
});

test("a call answered: the next round starts at once", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);

	assert.equal(await scene.round(), "at once");
});

test("not connected: no call, and the next round after the wait", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.disconnect();

	const next = await scene.round();

	assert.equal(next, "after the wait");
	assert.deepEqual(readingCalls(scene), []);
});

test("a connection file that cannot be read: no call", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.writeUnreadableConnection();

	const next = await scene.round();

	assert.equal(next, "after the wait");
	assert.deepEqual(readingCalls(scene), []);
});

test("connected with every switch off: no call", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.turnOff();

	const next = await scene.round();

	assert.equal(next, "after the wait");
	assert.deepEqual(readingCalls(scene), []);
});

test("the switch of another project on is enough for a call", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.sending.turnOff();
	await scene.sending.turnOn("XY");

	await scene.round();

	assert.equal(readingCalls(scene).length, 1);
});

test("after an update is handled, the next call asks past it", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(7, "/start"));
	await scene.round();

	await scene.round();

	assert.equal(readingCalls(scene)[1]?.offset, 8);
});

test("an answer with no update: the next call has no offset still", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	await scene.round();

	await scene.round();

	assert.equal("offset" in (readingCalls(scene)[1] ?? {}), false);
});

test("the updates of one answer are handled in the order given, and the last is kept", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(3, "q:AP:1:1"), typed(4, "A", { replyTo: 77 }));

	await scene.round();
	await scene.round();

	assert.equal((await scene.question(1)).answer, "B");
	assert.deepEqual(scene.saidTexts(), ["Answered on Telegram: B"]);
	assert.equal(readingCalls(scene)[1]?.offset, 5);
});

test("an update with neither a message nor a tap gets no call, and counts as handled", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write({ update_id: 3, edited_message: { message_id: 1 } });

	await scene.round();
	await scene.round();

	assert.deepEqual(
		scene.sending.methods().filter((method) => method !== "getUpdates"),
		[],
	);
	assert.equal(readingCalls(scene)[1]?.offset, 4);
});

test("the file keeps the bot, the last update handled and the clock's time", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.portal.atMinute(3);
	scene.write(typed(5, "/start"), typed(6, "/menu"));

	await scene.round();

	assert.deepEqual(
		JSON.parse(readFileSync(scene.readPointFile().path(), "utf8")),
		{
			bot: BOT,
			update: 6,
			at: "2026-12-04T12:03:00Z",
		},
	);
});

test("after a restart, the kept number is asked past, so nothing is handled twice", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(5, "q:AP:1:1"));
	await scene.round();
	scene.makeReaderAnew();

	await scene.round();

	assert.equal(readingCalls(scene)[1]?.offset, 6);
	assert.equal(scene.bodiesOf("answerCallbackQuery").length, 1);
});

test("a number kept for another bot counts as nothing kept", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(typed(5, "/start"));
	await scene.round();
	scene.sending.connect({ bot: "other_bot" });

	await scene.round();

	assert.equal("offset" in (readingCalls(scene)[1] ?? {}), false);
});

const KEPT_AGES: ReadonlyArray<readonly [string, number, boolean]> = [
	["a minute less than 6 days", 6 * 24 * 60 - 1, true],
	["6 days", 6 * 24 * 60, false],
	["7 days", 7 * 24 * 60, false],
];

for (const [age, minutes, isAskedPast] of KEPT_AGES) {
	test(`a number handled ${age} ago is ${isAskedPast ? "" : "not "}asked past`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		scene.write(typed(5, "/start"));
		await scene.round();
		scene.portal.atMinute(minutes);

		await scene.round();

		assert.equal(readingCalls(scene)[1]?.offset, isAskedPast ? 6 : undefined);
	});
}

const UNREADABLE_FILES: ReadonlyArray<readonly [string, string]> = [
	["not JSON", "not JSON"],
	["a JSON list", "[]"],
	["no bot", '{"update": 5, "at": "2026-12-04T12:00:00Z"}'],
	[
		"an update below 0",
		`{"bot": "${BOT}", "update": -1, "at": "2026-12-04T12:00:00Z"}`,
	],
	[
		"an update of 1.5",
		`{"bot": "${BOT}", "update": 1.5, "at": "2026-12-04T12:00:00Z"}`,
	],
	["an at that is no instant", `{"bot": "${BOT}", "update": 5, "at": "noon"}`],
];

for (const [name, text] of UNREADABLE_FILES) {
	test(`a kept file with ${name} counts as nothing kept`, async (context) => {
		const scene = await ReaderScene.withQuestionSent(context);
		writeFileSync(scene.readPointFile().path(), text);
		scene.makeReaderAnew();

		await scene.round();

		assert.equal("offset" in (readingCalls(scene)[0] ?? {}), false);
	});
}

test("a kept file of update 0 is asked past", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	writeFileSync(
		scene.readPointFile().path(),
		`{"bot": "${BOT}", "update": 0, "at": "2026-12-04T12:00:00Z"}`,
	);
	scene.makeReaderAnew();

	await scene.round();

	assert.equal(readingCalls(scene)[0]?.offset, 1);
});

test("a kept file that cannot be written is logged once, and the reader goes on from memory", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	const path = scene.readPointFile().path();
	mkdirSync(path);
	scene.write(typed(5, "/start"), typed(6, "/menu"));

	await scene.round();
	await scene.round();

	assert.deepEqual(readerLines(scene), [
		`What was read from Telegram could not be kept: ${path}`,
	]);
	assert.equal(readingCalls(scene)[1]?.offset, 7);
});

test("a held call ends at once when the round is stopped, and nothing is logged of it", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith("never");
	const stopping = new AbortController();
	const startedAt = performance.now();
	const round = scene.round(stopping.signal);
	await delay(HELD_MS);

	stopping.abort();
	const next = await round;

	assert.equal(next, "after the wait");
	assert.ok(performance.now() - startedAt < AT_ONCE_MS);
	assert.equal(readingCalls(scene).length, 1);
	assert.deepEqual(readerLines(scene), []);
});

test("a call not reached is logged with its reason, and the next round comes after the wait", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(NOT_REACHED);

	const next = await scene.round();

	assert.equal(next, "after the wait");
	assert.deepEqual(readerLines(scene), [
		"Reading from Telegram failed: not reached, the answer could not be read (HTTP 200)",
	]);
});

test("a call refused by another reader of the bot is logged with Telegram's words", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(CONFLICT);

	await scene.round();

	assert.deepEqual(readerLines(scene), [
		"Reading from Telegram failed: refused, 409 Conflict: terminated by other getUpdates request; make sure that only one bot instance is running",
	]);
});

test("a run of failures is logged once, and the call answered after it says it works again", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(NOT_REACHED);
	await scene.round();
	scene.readWith(CONFLICT);
	await scene.round();
	scene.readAsWritten();

	await scene.round();
	await scene.round();

	assert.deepEqual(readerLines(scene), [
		"Reading from Telegram failed: not reached, the answer could not be read (HTTP 200)",
		"Reading from Telegram works again.",
	]);
});

test("a failure after a call answered is logged again", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(NOT_REACHED);
	await scene.round();
	scene.readAsWritten();
	await scene.round();
	scene.readWith(CONFLICT);

	await scene.round();

	assert.equal(readerLines(scene).length, 3);
});

test("a call answered with no failure before logs nothing", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);

	await scene.round();

	assert.deepEqual(readerLines(scene), []);
});

test("a call that fails once the connection is gone is not logged", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(CONFLICT);
	scene.duringCall(() => scene.sending.disconnect());

	await scene.round();

	assert.deepEqual(readerLines(scene), []);
});

test("a call that fails once the connection names another bot is not logged", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(CONFLICT);
	scene.duringCall(() => scene.sending.connect({ bot: "other_bot" }));

	await scene.round();

	assert.deepEqual(readerLines(scene), []);
});

test("a failure not logged leaves a run of failures as it was: the next failure is not logged", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.readWith(NOT_REACHED);
	await scene.round();
	scene.readWith(CONFLICT);
	scene.duringCall(() => scene.sending.disconnect());
	await scene.round();
	scene.sending.connect();

	await scene.round();

	assert.equal(readerLines(scene).length, 1);
});

test("a round goes by the connection it read first: an answer read after a disconnect is recorded", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.write(tap(5, "q:AP:1:1"));
	scene.duringCall(() => scene.sending.disconnect());

	await scene.round();

	assert.equal((await scene.question(1)).answer, "B");
	assert.deepEqual(scene.bodiesOf("answerCallbackQuery"), [
		{ callback_query_id: "tap-5" },
	]);
	assert.equal(
		JSON.parse(readFileSync(scene.readPointFile().path(), "utf8")).bot,
		BOT,
	);
});

test("a reply Telegram refused is logged, not made again, and the update counts as handled", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.replyToMethodWith(
		"answerCallbackQuery",
		refused(400, "Bad Request: query is too old"),
	);
	scene.write(tap(5, "q:AP:1:1"));

	await scene.round();
	await scene.round();

	assert.deepEqual(readerLines(scene), [
		"Telegram did not take the reply to update 5: refused, 400 Bad Request: query is too old",
	]);
	assert.equal(scene.bodiesOf("answerCallbackQuery").length, 1);
	assert.equal(readingCalls(scene)[1]?.offset, 6);
});

test("a message of the bot not reached is logged with its reason", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.replyToMethodWith("sendMessage", NOT_REACHED);
	scene.write(typed(5, "A", { replyTo: 12 }));

	await scene.round();

	assert.deepEqual(readerLines(scene), [
		"Telegram did not take the reply to update 5: not reached, the answer could not be read (HTTP 200)",
	]);
});

test("a reply that fails is no try of a project: the Activity answer has no time since when Telegram is not reached", async (context) => {
	const scene = await ReaderScene.withQuestionSent(context);
	scene.sending.replyToMethodWith("sendMessage", NOT_REACHED);
	scene.readWith(NOT_REACHED);
	await scene.round();
	scene.readAsWritten();
	scene.write(typed(5, "A", { replyTo: 12 }));

	await scene.round();

	const { body } = await scene.portal.get("/projects/AP/activity");
	assert.equal("notReachedSince" in body.telegram, false);
});
