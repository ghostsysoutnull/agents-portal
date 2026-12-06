import type { TelegramAnswer } from "./activity-answer.ts";
import { type Html, html } from "./html.ts";
import { telegramSwitchAddress } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

const CONNECT_SENTENCE = html`Connect it with <code>bash tools/telegram.sh connect</code>, in the main folder.`;

// The line of the Activity page that says how Telegram stands for a project,
// with the button that turns it. Not connected and off, it has no button.
export class TelegramLine {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(telegram: TelegramAnswer): Html {
		if (telegram.connected) {
			return html`<p>Telegram: ${this.#state(telegram)} ${turnButton(this.#project, !telegram.on)} <span class="muted">through @${telegram.bot}</span></p>`;
		}
		if (telegram.on) {
			return html`<p>Telegram: on, but not connected. ${turnButton(this.#project, false)} ${CONNECT_SENTENCE}</p>`;
		}
		return html`<p>Telegram: not connected. ${CONNECT_SENTENCE}</p>`;
	}

	// The answer has notReachedSince only while the project is connected and on.
	#state({ on, notReachedSince }: TelegramAnswer): Html {
		if (notReachedSince !== undefined) {
			return html`on, not reached since <span class="time">${this.#times.clockTime(notReachedSince)}</span>`;
		}
		return html`${on ? "on" : "off"}`;
	}
}

// The script of telegramSwitchScript() sends what the button's attributes say.
function turnButton(project: string, turnsOn: boolean): Html {
	return html`<button data-telegram-address="${telegramSwitchAddress(project)}" data-telegram-on="${String(turnsOn)}">${turnsOn ? "Turn on" : "Turn off"}</button>`;
}
