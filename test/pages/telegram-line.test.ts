import assert from "node:assert/strict";
import { test } from "node:test";
import type { TelegramAnswer } from "../../src/pages/activity-answer.ts";
import { ActivityView } from "../../src/pages/activity-view.ts";

const CONNECT =
	"Connect it with <code>bash tools/telegram.sh connect</code>, in the main folder.";

function activityPage(telegram: TelegramAnswer, project = "AP"): string {
	const answer = {
		asOf: "2026-12-04T12:00:00Z",
		telegram,
		sessions: [],
		deadSessions: [],
		feed: [],
		work: { started: [], doneToday: [], open: 0 },
	};
	return new ActivityView(project, answer, "UTC").render().toString();
}

// The line of Telegram, as the page has it.
function telegramLineOf(page: string): string {
	return /<p>Telegram: .*<\/p>/.exec(page)?.[0] ?? "";
}

function buttonOf(turnsOn: boolean): string {
	return `<button data-telegram-address="/api/projects/AP/telegram" data-telegram-on="${turnsOn}">${turnsOn ? "Turn on" : "Turn off"}</button>`;
}

const CASES: ReadonlyArray<readonly [string, TelegramAnswer, string]> = [
	[
		"connected and off",
		{ connected: true, on: false, bot: "portal_bot" },
		`<p>Telegram: off ${buttonOf(true)} <span class="muted">through @portal_bot</span></p>`,
	],
	[
		"connected and on",
		{ connected: true, on: true, bot: "portal_bot" },
		`<p>Telegram: on ${buttonOf(false)} <span class="muted">through @portal_bot</span></p>`,
	],
	[
		"not connected and off",
		{ connected: false, on: false },
		`<p>Telegram: not connected. ${CONNECT}</p>`,
	],
	[
		"not connected and on",
		{ connected: false, on: true },
		`<p>Telegram: on, but not connected. ${buttonOf(false)} ${CONNECT}</p>`,
	],
];

for (const [name, telegram, line] of CASES) {
	test(`the Telegram line of a project ${name}`, () => {
		const page = activityPage(telegram);

		assert.equal(telegramLineOf(page), line);
	});
}

test("the Telegram line is under the line of the update and above the work and the sessions", () => {
	const page = activityPage({ connected: false, on: false });

	assert.match(
		page,
		/The page updates itself [^\n]*<\/p>\n<p>Telegram: [^\n]*\n<h2>Work<\/h2>[\s\S]*<h2>Sessions<\/h2>/,
	);
});

test("a bot's user name with a < in it is shown as text", () => {
	const page = activityPage({ connected: true, on: false, bot: "<b>bot" });

	assert.match(telegramLineOf(page), /through @&lt;b&gt;bot<\/span>/);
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
