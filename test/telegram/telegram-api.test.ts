import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
	type CallEnding,
	TelegramApi,
} from "../../src/telegram/telegram-api.ts";
import {
	addressWithNothing,
	answered,
	refused,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { KEY } from "./telegram-scene.ts";

// Long enough for a busy machine: a case with no answer passes SHORT_WAIT.
const REPLY_WAIT = Temporal.Duration.from({ seconds: 10 });

const SHORT_WAIT = Temporal.Duration.from({ milliseconds: 50 });

// In milliseconds. The limit's timer and the steady clock that measures a
// call are not the same clock, so a call may measure a little under its limit.
const TIMER_SLACK = 5;

let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
});

async function apiAnswering(
	answer: TelegramAnswering,
	replyWait = REPLY_WAIT,
): Promise<TelegramApi> {
	telegram = await StandInTelegram.start(answer);
	return apiAt(telegram.url(), replyWait);
}

function apiAt(apiUrl: string, replyWait = REPLY_WAIT): TelegramApi {
	return new TelegramApi({ apiUrl, token: KEY, replyWait });
}

// The ending is compared whole, with its own time once that is checked to be
// whole milliseconds.
function assertNotReached(ending: CallEnding<unknown>, reason: string): void {
	const elapsedMilliseconds = elapsedOf(ending);
	assert.ok(Number.isInteger(elapsedMilliseconds), `${elapsedMilliseconds}`);
	assert.deepEqual(ending, {
		kind: "not reached",
		reason,
		elapsedMilliseconds,
	});
}

function elapsedOf(ending: CallEnding<unknown>): number {
	if (ending.kind !== "not reached") {
		assert.fail(`The call ended as ${ending.kind}`);
	}
	return ending.elapsedMilliseconds;
}

test("a call is posted to the bot's address with its body as JSON", async () => {
	const api = await apiAnswering(() => answered([]));

	await api.getUpdates({ offset: 7, timeout: 0 });

	assert.deepEqual(telegram?.calls, [
		{ token: KEY, method: "getUpdates", body: { offset: 7, timeout: 0 } },
	]);
});

test("an answer with ok true gives its result", async () => {
	const api = await apiAnswering(() => answered({ username: "portal_bot" }));

	const ending = await api.getMe();

	assert.deepEqual(ending, {
		kind: "answered",
		result: { username: "portal_bot" },
	});
});

test("an answer with ok false gives its code and description", async () => {
	const api = await apiAnswering(() => refused(429, "Too Many Requests"));

	const ending = await api.sendMessage(1, "hello");

	assert.deepEqual(ending, {
		kind: "refused",
		errorCode: 429,
		description: "Too Many Requests",
	});
});

test("with nothing listening at the address, Telegram is not reached", async () => {
	const api = apiAt(await addressWithNothing());

	const ending = await api.getMe();

	assertNotReached(ending, "the connection failed (ECONNREFUSED)");
});

test("with no answer in time, Telegram is not reached", async () => {
	const api = await apiAnswering(() => "never", SHORT_WAIT);

	const ending = await api.getMe();

	assertNotReached(ending, "no answer within 0.05 s");
});

test("with an answer that is not JSON, Telegram is not reached", async () => {
	const api = await apiAnswering(() => "not json");

	const ending = await api.getMe();

	assertNotReached(ending, "the answer could not be read (HTTP 200)");
});

const UNREADABLE_ANSWERS: ReadonlyArray<
	readonly [string, TelegramAnswering, string]
> = [
	[
		"text with status 502",
		() => ({ status: 502, text: "Bad Gateway" }),
		"the answer could not be read (HTTP 502)",
	],
	[
		"JSON of neither shape",
		() => ({ status: 200, body: { hello: "world" } }),
		"the answer could not be read (HTTP 200)",
	],
	[
		"ok true with a result that does not fit",
		() => answered({ first_name: "Portal" }),
		"the answer could not be read (HTTP 200)",
	],
	[
		"an answer closed halfway",
		() => "closed halfway",
		"the answer could not be read (HTTP 200)",
	],
];

for (const [name, answer, reason] of UNREADABLE_ANSWERS) {
	test(`with ${name}, Telegram is not reached: ${reason}`, async () => {
		const api = await apiAnswering(answer);

		const ending = await api.getMe();

		assertNotReached(ending, reason);
	});
}

const LATE_ANSWERS: ReadonlyArray<readonly [string, TelegramAnswering]> = [
	["no answer", () => "never"],
	["the status, and the rest held", () => "held after status"],
];

for (const [name, answer] of LATE_ANSWERS) {
	test(`with ${name} past a limit of 50 ms: no answer within 0.05 s, after the limit`, async () => {
		telegram = await StandInTelegram.start(answer);
		const api = apiAt(telegram.url(), SHORT_WAIT);

		const ending = await api.getMe();

		assertNotReached(ending, "no answer within 0.05 s");
		assert.ok(elapsedOf(ending) >= 50 - TIMER_SLACK, `${elapsedOf(ending)}`);
	});
}

test("getUpdates held for 1 s with a wait of 50 ms: no answer within 1.05 s, after the limit", async () => {
	telegram = await StandInTelegram.start(() => "never");
	const api = apiAt(telegram.url(), SHORT_WAIT);

	const ending = await api.getUpdates({ timeout: 1 });

	assertNotReached(ending, "no answer within 1.05 s");
	assert.ok(elapsedOf(ending) >= 1050 - TIMER_SLACK, `${elapsedOf(ending)}`);
});

test("no failure of a call holds the key", async () => {
	const answers: ReadonlyArray<
		readonly [TelegramAnswering, Temporal.Duration]
	> = [
		[() => refused(401, "Unauthorized"), REPLY_WAIT],
		[() => "never", SHORT_WAIT],
		[() => "not json", REPLY_WAIT],
	];
	const endings = [await apiAt(await addressWithNothing()).getMe()];
	for (const [answer, replyWait] of answers) {
		endings.push(await (await apiAnswering(answer, replyWait)).getMe());
		await telegram?.stop();
		telegram = undefined;
	}

	assert.doesNotMatch(JSON.stringify(endings), /secret-key/);
});

const BOLD = [{ type: "bold", offset: 0, length: 2 }] as const;

test("a message sent with entities carries them, and one with none has no entities key", async () => {
	const api = await apiAnswering(() => answered({ message_id: 1 }));

	await api.sendMessage(1, "hi", BOLD);
	await api.sendMessage(1, "hi");

	assert.deepEqual(
		telegram?.callsOf("sendMessage").map(({ body }) => body),
		[
			{ chat_id: 1, text: "hi", entities: BOLD },
			{ chat_id: 1, text: "hi" },
		],
	);
});

test("a message sent silently carries its entities", async () => {
	const api = await apiAnswering(() => answered({ message_id: 1 }));

	await api.sendMessageSilently(1, "hi", BOLD);
	await api.sendMessageSilently(1, "hi");

	assert.deepEqual(
		telegram?.callsOf("sendMessage").map(({ body }) => body),
		[
			{ chat_id: 1, text: "hi", entities: BOLD, disable_notification: true },
			{ chat_id: 1, text: "hi", disable_notification: true },
		],
	);
});

test("a question sent, and a message changed, carry their entities and a button's style", async () => {
	const api = await apiAnswering(() => answered({ message_id: 7 }));
	const reply_markup = {
		inline_keyboard: [
			[{ text: "A", callback_data: "q:AP:1:0", style: "success" as const }],
		],
	};

	await api.sendQuestion(1, { text: "hi", entities: BOLD, reply_markup });
	await api.editMessageText(1, { message_id: 7, text: "hi", entities: BOLD });

	assert.deepEqual(telegram?.callsOf("sendMessage")[0]?.body, {
		chat_id: 1,
		text: "hi",
		entities: BOLD,
		reply_markup,
	});
	assert.deepEqual(telegram?.callsOf("editMessageText")[0]?.body, {
		chat_id: 1,
		message_id: 7,
		text: "hi",
		entities: BOLD,
	});
});

test("a change of buttons alone posts the chat, the message and the buttons, and a blue button's style", async () => {
	const api = await apiAnswering(() => answered({ message_id: 7 }));
	const reply_markup = {
		inline_keyboard: [
			[
				{
					text: "Send 1A",
					callback_data: "s:AP:1:A",
					style: "primary" as const,
				},
			],
		],
	};

	const ending = await api.editMessageReplyMarkup(1, {
		message_id: 7,
		reply_markup,
	});

	assert.equal(ending.kind, "answered");
	assert.deepEqual(telegram?.callsOf("editMessageReplyMarkup")[0]?.body, {
		chat_id: 1,
		message_id: 7,
		reply_markup,
	});
});
