import type { TelegramAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { telegramSwitchAddress } from "./project-paths.ts";

const CONNECT_SENTENCE = html`Connect it with <code>bash tools/telegram.sh connect</code>, in the main folder.`;

// The line of the Activity page that says how Telegram stands for a project,
// with the button that turns it. Not connected and off, it has no button.
export function telegramLine(project: string, telegram: TelegramAnswer): Html {
	if (telegram.connected) {
		const state = telegram.on ? "on" : "off";
		return html`<p>Telegram: ${state} ${turnButton(project, !telegram.on)} <span class="muted">through @${telegram.bot}</span></p>`;
	}
	if (telegram.on) {
		return html`<p>Telegram: on, but not connected. ${turnButton(project, false)} ${CONNECT_SENTENCE}</p>`;
	}
	return html`<p>Telegram: not connected. ${CONNECT_SENTENCE}</p>`;
}

// The script of telegramSwitchScript() sends what the button's attributes say.
function turnButton(project: string, turnsOn: boolean): Html {
	return html`<button data-telegram-address="${telegramSwitchAddress(project)}" data-telegram-on="${String(turnsOn)}">${turnsOn ? "Turn on" : "Turn off"}</button>`;
}
