import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { whatHappened } from "./message-text.ts";
import { CHAT, TelegramPortal } from "./telegram-portal.ts";
import { KEY } from "./telegram-scene.ts";

// The timer and the sender together, as the portal assembles them, with a
// few milliseconds in place of the 5 seconds between passes.

const POLL_MS = 5;
// Far longer than a few passes take.
const GIVE_UP_MS = 5_000;

const LEAD_LINE = whatHappened("Session 2\n👋 took the lead");

const QUESTION = "Shall I go on?";

const QUESTION_MESSAGE = `AP · session 1 asks\n\n${QUESTION}`;

async function waitForMessage(
	scene: TelegramPortal,
	text: string,
): Promise<void> {
	const givenUpAt = performance.now() + GIVE_UP_MS;
	while (performance.now() < givenUpAt) {
		if (scene.telegram.calls.some(({ body }) => body?.text === text)) {
			return;
		}
		await delay(POLL_MS);
	}
}

test("once started, what happens arrives at the chat with no pass called by hand", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post("/projects/AP/telegram", { on: true });
	scene.portal.atMinute(1);
	await scene.portal.post("/projects/AP/lead", { agent: "Claude Code" });

	scene.portal.telegramTimer().start();
	await waitForMessage(scene, LEAD_LINE);
	scene.portal.telegramTimer().stop();

	assert.deepEqual(scene.telegram.callsOf("sendMessage").slice(1), [
		{
			token: KEY,
			method: "sendMessage",
			body: {
				chat_id: CHAT,
				text: LEAD_LINE,
				entities: [
					{ type: "bold", offset: 0, length: 18 },
					{ type: "bold", offset: 20, length: 9 },
				],
				disable_notification: true,
			},
		},
	]);
});

test("once started, a question arrives at the chat with its buttons, with no pass called by hand", async (context) => {
	const scene = await TelegramPortal.start(context);
	scene.connect();
	await scene.portal.post("/projects/AP/telegram", { on: true });
	await scene.portal.post("/projects/AP/questions", {
		session: 1,
		text: QUESTION,
		options: ["A"],
	});

	scene.portal.telegramTimer().start();
	await waitForMessage(scene, QUESTION_MESSAGE);
	scene.portal.telegramTimer().stop();

	assert.deepEqual(scene.telegram.callsOf("sendMessage").slice(1), [
		{
			token: KEY,
			method: "sendMessage",
			body: {
				chat_id: CHAT,
				text: QUESTION_MESSAGE,
				entities: [{ type: "bold", offset: 0, length: 19 }],
				reply_markup: {
					inline_keyboard: [[{ text: "A", callback_data: "q:AP:1:0" }]],
				},
			},
		},
	]);
});
