import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
	notReachedLine,
	refusedLine,
} from "../../src/telegram/call-failure-lines.ts";
import {
	type CallEnding,
	TelegramApi,
} from "../../src/telegram/telegram-api.ts";
import {
	addressWithNothing,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { KEY } from "./telegram-scene.ts";

const SHORT_WAIT = Temporal.Duration.from({ milliseconds: 50 });
// Long enough for a busy machine: only the case with no answer waits it out.
const ANSWER_WAIT = Temporal.Duration.from({ seconds: 10 });

let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
});

async function getMeAt(
	apiUrl: string,
	replyWait = ANSWER_WAIT,
): Promise<CallEnding<unknown>> {
	const api = new TelegramApi({ apiUrl, token: KEY, replyWait });
	return api.getMe();
}

async function getMeAnswered(
	answer: TelegramAnswering,
	replyWait = ANSWER_WAIT,
): Promise<CallEnding<unknown>> {
	telegram = await StandInTelegram.start(answer);
	return getMeAt(telegram.url(), replyWait);
}

function lineOf(ending: CallEnding<unknown>): string {
	if (ending.kind !== "not reached") {
		assert.fail(`The call ended as ${ending.kind}`);
	}
	return notReachedLine("AP", ending);
}

test("a call not reached: the line has its reason and its time, in whole milliseconds", () => {
	const line = notReachedLine("AP", {
		kind: "not reached",
		reason: "the connection failed (ECONNREFUSED)",
		elapsedMilliseconds: 12,
	});

	assert.equal(
		line,
		"Telegram was not reached for AP: the connection failed (ECONNREFUSED), after 12 ms",
	);
});

test("a refusal for too many messages taken as not reached: the line has no time", () => {
	const line = notReachedLine("AP", {
		kind: "refused",
		errorCode: 429,
		description: "Too Many Requests: retry after 5",
	});

	assert.equal(line, "Telegram was not reached for AP: refused with 429");
});

test("a refusal: the line has its code and description", () => {
	const line = refusedLine("AP", {
		kind: "refused",
		errorCode: 403,
		description: "Forbidden: bot was blocked by the user",
	});

	assert.equal(
		line,
		"Telegram refused the message for AP: 403 Forbidden: bot was blocked by the user",
	);
});

test("no line of the three reasons holds the key or /bot", async () => {
	const lines = [
		lineOf(await getMeAt(await addressWithNothing())),
		lineOf(await getMeAnswered(() => "never", SHORT_WAIT)),
	];
	await telegram?.stop();
	lines.push(lineOf(await getMeAnswered(() => "not json")));

	assert.deepEqual(
		lines.map((line) => line.replace(/after \d+ ms$/, "after <n> ms")),
		[
			"Telegram was not reached for AP: the connection failed (ECONNREFUSED), after <n> ms",
			"Telegram was not reached for AP: no answer within 0.05 s, after <n> ms",
			"Telegram was not reached for AP: the answer could not be read (HTTP 200), after <n> ms",
		],
	);
	assert.ok(lines.every((line) => !line.includes(KEY)));
	assert.ok(lines.every((line) => !line.includes("/bot")));
});
