import assert from "node:assert/strict";
import { test } from "node:test";
import type { TelegramAnswer } from "../../src/pages/activity-answer.ts";
import { activityViewWithoutTimeline } from "./timeline-fixtures.ts";

// The line of Telegram on the Activity page while the project's last try to
// send did not reach Telegram.

const AS_OF = "2026-12-04T15:00:00Z";

function activityPage(telegram: TelegramAnswer): string {
	const answer = {
		asOf: AS_OF,
		telegram,
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
	};
	return activityViewWithoutTimeline(
		{ key: "AP", name: "Agents Portal" },
		answer,
		"UTC",
	)
		.render()
		.toString();
}

function notReachedSince(time: string): TelegramAnswer {
	return {
		connected: true,
		on: true,
		onSince: "2026-12-04T09:00:00Z",
		bot: "portal_bot",
		notReachedSince: time,
	};
}

// The line of Telegram, as the page has it.
function telegramLineOf(page: string): string {
	return /<div class="tg">.*<\/div>/.exec(page)?.[0] ?? "";
}

// The line's words in order, without its tags and its paper plane.
function wordsOf(line: string): string {
	return line
		.replace(/<svg.*?<\/svg>/, "")
		.replace(/<[^>]*>/g, "")
		.replace(/\s+/g, " ");
}

test("with notReachedSince the mark is red and reads Telegram not reached", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.match(
		telegramLineOf(page),
		/^<div class="tg"><span class="mark red tg-mark"><svg.*<\/svg>Telegram not reached<\/span>/,
	);
});

test("with notReachedSince of the day of the answer: the words, the time and the bot, in that order", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.equal(
		wordsOf(telegramLineOf(page)),
		"Telegram not reached since 14:02:07 via @portal_bot",
	);
});

test("with notReachedSince, the time is a red clock", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.match(
		telegramLineOf(page),
		/ since <span class="clock unreached">14<span class="colon">:<\/span>02<span class="colon">:<\/span>07<\/span> /,
	);
});

test("with notReachedSince, the switch is on and turns Telegram off", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.match(
		telegramLineOf(page),
		/<button class="switch on" role="switch" aria-checked="true" title="Turn off" aria-label="Turn off" data-telegram-address="\/api\/projects\/AP\/telegram" data-telegram-on="false">/,
	);
});

test("with notReachedSince of the day before the answer: the date before the time", () => {
	const page = activityPage(notReachedSince("2026-12-03T23:59:30Z"));

	assert.equal(
		wordsOf(telegramLineOf(page)),
		"Telegram not reached since 2026-12-03 23:59:30 via @portal_bot",
	);
});
