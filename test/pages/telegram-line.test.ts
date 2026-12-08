import assert from "node:assert/strict";
import { test } from "node:test";
import type { TelegramAnswer } from "../../src/pages/activity-answer.ts";
import { activityViewWithoutTimeline } from "./timeline-fixtures.ts";

const CONNECT =
	"Connect it with <code>bash tools/telegram.sh connect</code>, from any folder of the repository.";

function activityPage(telegram: TelegramAnswer, project = "AP"): string {
	const answer = {
		asOf: "2026-12-04T12:00:00Z",
		telegram,
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
		questions: [],
	};
	return activityViewWithoutTimeline(
		{ key: project, name: "Agents Portal" },
		answer,
		"UTC",
	)
		.render()
		.toString();
}

// The line of Telegram, as the page has it, without the paper plane's drawing.
function telegramLineOf(page: string): string {
	const line = /<div class="tg">.*<\/div>/.exec(page)?.[0] ?? "";
	return line.replace(/<svg.*?<\/svg>/, "");
}

function markOf(colour: string, words: string): string {
	return `<span class="mark ${colour} tg-mark">${words}</span>`;
}

// The switch as it is drawn: on when Telegram is on, and clicked to turn it
// the other way.
function switchOf(isOn: boolean): string {
	const turn = isOn ? "Turn off" : "Turn on";
	return `<button class="switch${isOn ? " on" : ""}" role="switch" aria-checked="${isOn}" title="${turn}" aria-label="${turn}" data-telegram-address="/api/projects/AP/telegram" data-telegram-on="${!isOn}"><span class="knob"></span></button>`;
}

const VIA_BOT = '<span class="muted">via @portal_bot</span>';
const HOW_TO_CONNECT = `<span class="muted">${CONNECT}</span>`;

const CASES: ReadonlyArray<readonly [string, TelegramAnswer, string]> = [
	[
		"connected and off",
		{ connected: true, on: false, bot: "portal_bot" },
		`${markOf("grey", "Telegram off")} ${switchOf(false)} ${VIA_BOT}`,
	],
	[
		"connected and on",
		{ connected: true, on: true, bot: "portal_bot" },
		`${markOf("blue", "Telegram on")} ${switchOf(true)} ${VIA_BOT}`,
	],
	[
		"not connected and off",
		{ connected: false, on: false },
		`${markOf("amber", "Telegram not connected")} ${HOW_TO_CONNECT}`,
	],
	[
		"not connected and on",
		{ connected: false, on: true },
		`${markOf("amber", "Telegram not connected")} ${switchOf(true)} ${HOW_TO_CONNECT}`,
	],
];

for (const [name, telegram, line] of CASES) {
	test(`the Telegram line of a project ${name}`, () => {
		const page = activityPage(telegram);

		assert.equal(telegramLineOf(page), `<div class="tg">${line}</div>`);
	});
}

test("the Telegram line is in the head, under the line of the update, and above the work and the sessions", () => {
	const page = activityPage({ connected: false, on: false });

	assert.match(
		page,
		/class="freshness live"[^\n]*\n<div class="freshness down"[^\n]*\n<div class="tg">[^\n]*\n<\/div>\n<\/header>\n<section class="panel tl"[^>]*><h2>Timeline[\s\S]*?<section class="panel"><h2>Work[\s\S]*<h2>Sessions<\/h2>/,
	);
});

test("a bot's user name with a < in it is shown as text", () => {
	const page = activityPage({ connected: true, on: false, bot: "<b>bot" });

	assert.match(telegramLineOf(page), /via @&lt;b&gt;bot<\/span>/);
});

test("a project's key is written in the button's address as in the page's links", () => {
	const page = activityPage(
		{ connected: true, on: false, bot: "portal_bot" },
		"A/P",
	);

	assert.match(page, /href="\/projects\/A%2FP"/);
	assert.match(
		page,
		/data-telegram-address="\/api\/projects\/A%2FP\/telegram"/,
	);
});

for (const [name, telegram] of CASES) {
	test(`the page of a project ${name} has the switch's script once`, () => {
		const page = activityPage(telegram);

		assert.equal(page.match(/async function turnTelegram/g)?.length, 1);
	});
}
