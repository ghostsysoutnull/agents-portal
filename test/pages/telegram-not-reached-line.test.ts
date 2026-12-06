import assert from "node:assert/strict";
import { test } from "node:test";
import type { TelegramAnswer } from "../../src/pages/activity-answer.ts";
import { ActivityView } from "../../src/pages/activity-view.ts";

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
	};
	return new ActivityView("AP", answer, "UTC").render().toString();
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
	return /<p>Telegram: .*<\/p>/.exec(page)?.[0] ?? "";
}

// The line's words in order, without its tags.
function wordsOf(line: string): string {
	return line.replace(/<[^>]*>/g, "");
}

test("with notReachedSince of the day of the answer: the words, Turn off and the bot, in that order", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.equal(
		wordsOf(telegramLineOf(page)),
		"Telegram: on, not reached since 14:02:07 Turn off through @portal_bot",
	);
});

test("with notReachedSince, the button turns the switch off", () => {
	const page = activityPage(notReachedSince("2026-12-04T14:02:07Z"));

	assert.match(
		telegramLineOf(page),
		/<button data-telegram-address="\/api\/projects\/AP\/telegram" data-telegram-on="false">Turn off<\/button>/,
	);
});

test("with notReachedSince of the day before the answer: the date before the time", () => {
	const page = activityPage(notReachedSince("2026-12-03T23:59:30Z"));

	assert.equal(
		wordsOf(telegramLineOf(page)),
		"Telegram: on, not reached since 2026-12-03 23:59:30 Turn off through @portal_bot",
	);
});
