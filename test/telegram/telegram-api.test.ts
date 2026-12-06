import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { TelegramApi } from "../../src/telegram/telegram-api.ts";
import {
	addressWithNothing,
	answered,
	refused,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { KEY } from "./telegram-scene.ts";

const REPLY_WAIT = Temporal.Duration.from({ milliseconds: 200 });

let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
});

async function apiAnswering(answer: TelegramAnswering): Promise<TelegramApi> {
	telegram = await StandInTelegram.start(answer);
	return apiAt(telegram.url());
}

function apiAt(apiUrl: string): TelegramApi {
	return new TelegramApi({ apiUrl, token: KEY, replyWait: REPLY_WAIT });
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

	assert.deepEqual(ending, { kind: "not reached" });
});

test("with no answer in time, Telegram is not reached", async () => {
	const api = await apiAnswering(() => "never");

	const ending = await api.getMe();

	assert.deepEqual(ending, { kind: "not reached" });
});

test("with an answer that is not JSON, Telegram is not reached", async () => {
	const api = await apiAnswering(() => "not json");

	const ending = await api.getMe();

	assert.deepEqual(ending, { kind: "not reached" });
});

test("no failure of a call holds the key", async () => {
	const answers: TelegramAnswering[] = [
		() => refused(401, "Unauthorized"),
		() => "never",
		() => "not json",
	];
	const endings = [await apiAt(await addressWithNothing()).getMe()];
	for (const answer of answers) {
		endings.push(await (await apiAnswering(answer)).getMe());
		await telegram?.stop();
		telegram = undefined;
	}

	assert.doesNotMatch(JSON.stringify(endings), /secret-key/);
});
