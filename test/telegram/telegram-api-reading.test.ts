import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { TelegramApi } from "../../src/telegram/telegram-api.ts";
import {
	answered,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { KEY } from "./telegram-scene.ts";

// The reader's two calls: getUpdates, each entry read alone and ended at once
// by a signal, and answerCallbackQuery.

const REPLY_WAIT = Temporal.Duration.from({ milliseconds: 200 });

// Far below the limit of a call held for a second.
const AT_ONCE_MS = 500;

const REQUEST = { timeout: 0 } as const;

const TAP = { id: "tap-1", from: { id: 4242 }, data: "q:AP:1:0" };

const MESSAGE = {
	message_id: 5,
	date: 1_796_000_000,
	chat: { id: 4242 },
	text: "B",
	reply_to_message: { message_id: 77 },
};

let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
});

async function apiAnswering(answer: TelegramAnswering): Promise<TelegramApi> {
	telegram = await StandInTelegram.start(answer);
	return new TelegramApi({
		apiUrl: telegram.url(),
		token: KEY,
		replyWait: REPLY_WAIT,
	});
}

function readUpdates(api: TelegramApi) {
	return api.readUpdates(REQUEST, new AbortController().signal);
}

test("the reader's getUpdates posts its request as it is given", async () => {
	const api = await apiAnswering(() => answered([]));
	const request = {
		offset: 8,
		timeout: 0,
		allowed_updates: ["message", "callback_query"],
	};

	await api.readUpdates(request, new AbortController().signal);

	assert.deepEqual(telegram?.calls, [
		{ token: KEY, method: "getUpdates", body: request },
	]);
});

test("a tap and a message are read with what the reader needs of them", async () => {
	const api = await apiAnswering(() =>
		answered([
			{ update_id: 1, callback_query: { ...TAP, message: { message_id: 3 } } },
			{ update_id: 2, message: { ...MESSAGE, from: { id: 4242 } } },
		]),
	);

	const ending = await readUpdates(api);

	assert.deepEqual(ending, {
		kind: "answered",
		result: [
			{ update_id: 1, callback_query: TAP },
			{ update_id: 2, message: MESSAGE },
		],
	});
});

test("a tap with no data, and a message with no text and no reply, are read", async () => {
	const { data: _, ...tapWithNoData } = TAP;
	const { text: __, reply_to_message: ___, ...picture } = MESSAGE;
	const api = await apiAnswering(() =>
		answered([
			{ update_id: 1, callback_query: tapWithNoData },
			{ update_id: 2, message: picture },
		]),
	);

	const ending = await readUpdates(api);

	assert.deepEqual(ending, {
		kind: "answered",
		result: [
			{ update_id: 1, callback_query: tapWithNoData },
			{ update_id: 2, message: picture },
		],
	});
});

const UNKNOWN_SHAPES: ReadonlyArray<readonly [string, object]> = [
	["a tap with no id", { callback_query: { from: { id: 1 } } }],
	["a tap with no from", { callback_query: { id: "x" } }],
	["a message with no date", { message: { message_id: 1, chat: { id: 1 } } }],
	["a message whose text is no text", { message: { ...MESSAGE, text: 12 } }],
	[
		"a reply with no message_id",
		{ message: { ...MESSAGE, reply_to_message: {} } },
	],
	["an edited message", { edited_message: MESSAGE }],
];

for (const [name, entry] of UNKNOWN_SHAPES) {
	test(`${name} is read as its update_id alone, and the entries beside it are read`, async () => {
		const api = await apiAnswering(() =>
			answered([
				{ update_id: 1, ...entry },
				{ update_id: 2, callback_query: TAP },
			]),
		);

		const ending = await readUpdates(api);

		const [unknown, tap] = ending.kind === "answered" ? ending.result : [];
		assert.equal(unknown?.update_id, 1);
		assert.equal(unknown?.message, undefined);
		assert.equal(unknown?.callback_query, undefined);
		assert.deepEqual(tap, { update_id: 2, callback_query: TAP });
	});
}

const UNNUMBERED: ReadonlyArray<readonly [string, unknown]> = [
	["an entry with no update_id", { callback_query: TAP }],
	["an entry with an update_id of 1.5", { update_id: 1.5 }],
	["an entry that is no object", 7],
];

for (const [name, entry] of UNNUMBERED) {
	test(`${name} makes the whole answer unreadable`, async () => {
		const api = await apiAnswering(() =>
			answered([{ update_id: 1, callback_query: TAP }, entry]),
		);

		const ending = await readUpdates(api);

		assert.equal(ending.kind, "not reached");
		assert.equal(
			ending.kind === "not reached" && ending.reason,
			"the answer could not be read (HTTP 200)",
		);
	});
}

test("a held getUpdates ends at once when the signal is given", async () => {
	const api = await apiAnswering(() => "never");
	const stopping = new AbortController();
	const startedAt = performance.now();

	const reading = api.readUpdates({ timeout: 1 }, stopping.signal);
	stopping.abort();
	const ending = await reading;

	assert.equal(ending.kind, "not reached");
	assert.ok(performance.now() - startedAt < AT_ONCE_MS);
});

test("a held getUpdates whose signal is not given ends at its limit", async () => {
	const api = await apiAnswering(() => "never");

	const ending = await readUpdates(api);

	assert.equal(
		ending.kind === "not reached" && ending.reason,
		"no answer within 0.2 s",
	);
});

test("answerCallbackQuery posts the tap's id, and its text when it has one", async () => {
	const api = await apiAnswering(() => answered(true));

	await api.answerCallbackQuery({ callback_query_id: "tap-1" });
	await api.answerCallbackQuery({ callback_query_id: "tap-2", text: "Hi" });

	assert.deepEqual(
		telegram?.calls.map(({ method, body }) => ({ method, body })),
		[
			{ method: "answerCallbackQuery", body: { callback_query_id: "tap-1" } },
			{
				method: "answerCallbackQuery",
				body: { callback_query_id: "tap-2", text: "Hi" },
			},
		],
	);
});

test("answerCallbackQuery does not read its answer's result", async () => {
	const api = await apiAnswering(() => answered({ anything: "at all" }));

	const ending = await api.answerCallbackQuery({ callback_query_id: "tap-1" });

	assert.equal(ending.kind, "answered");
});
