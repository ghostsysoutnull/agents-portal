import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { answered, type TelegramCall } from "./stand-in-telegram.ts";
import { CHAT, TelegramPortal } from "./telegram-portal.ts";

// The reader as the portal assembles it, started and stopped with the
// sender, with a few milliseconds in place of the 5 seconds.

const POLL_MS = 5;
// Far longer than a few rounds and passes take.
const GIVE_UP_MS = 5_000;
// Long enough for several rounds, were any to start.
const WATCH_MS = 100;

const TAP_ON_B = {
	update_id: 1,
	callback_query: {
		id: "tap-1",
		from: { id: CHAT, is_bot: false, first_name: "Anna" },
		data: "q:AP:1:1",
	},
};

async function waitFor(isDone: () => boolean): Promise<void> {
	const givenUpAt = performance.now() + GIVE_UP_MS;
	while (!isDone() && performance.now() < givenUpAt) {
		await delay(POLL_MS);
	}
}

// Telegram that gives the tap to the first getUpdates after the question was
// sent, as a tap is on the question's message, and holds every later one
// open. Before the question is sent, getUpdates finds nothing. It answers
// every other call.
function telegramWithTap() {
	let isQuestionSent = false;
	let isTapGiven = false;
	return ({ method, body }: TelegramCall) => {
		if (method !== "getUpdates") {
			if (method === "sendMessage" && /Which\?/.test(String(body.text))) {
				isQuestionSent = true;
			}
			return answered({ message_id: 77 });
		}
		if (!isQuestionSent) {
			return answered([]);
		}
		if (isTapGiven) {
			return "never" as const;
		}
		isTapGiven = true;
		return answered([TAP_ON_B]);
	};
}

// AP on, connected, and question 1 of session 1 asked with A and B.
async function portalWithQuestion(
	scene: TelegramPortal,
): Promise<TelegramPortal> {
	scene.connect();
	await scene.portal.post("/projects/AP/telegram", { on: true });
	await scene.portal.post("/projects/AP/questions", {
		session: 1,
		text: "Which?",
		options: ["A", "B"],
	});
	return scene;
}

test("once started, a tap answers the question and its message changes, with no round called by hand", async (context) => {
	const scene = await portalWithQuestion(
		await TelegramPortal.start(context, telegramWithTap()),
	);

	scene.portal.telegramTimer().start();
	await waitFor(() => scene.telegram.callsOf("editMessageText").length > 0);
	scene.portal.telegramTimer().stop();

	assert.deepEqual(scene.telegram.callsOf("answerCallbackQuery")[0]?.body, {
		callback_query_id: "tap-1",
	});
	assert.equal(
		scene.telegram.callsOf("editMessageText")[0]?.body.text,
		"AP · session 1 asks\n\nWhich?\n\nAnswered on Telegram: B",
	);
});

test("a stop ends the held call: nothing is logged of it, and no call follows", async (context) => {
	const scene = await portalWithQuestion(await TelegramPortal.start(context));
	scene.portal.telegramTimer().start();
	await waitFor(() => scene.telegram.callsOf("getUpdates").length > 0);

	scene.portal.telegramTimer().stop();
	await delay(WATCH_MS);

	assert.equal(scene.telegram.callsOf("getUpdates").length, 1);
	assert.deepEqual(
		scene.portal
			.loggedLines()
			.filter((line) => /reading from Telegram/i.test(line)),
		[],
	);
});
