import type { TelegramAnswer } from "./activity-answer.ts";
import { clockHtml } from "./clock-html.ts";
import { type Html, html } from "./html.ts";
import { type TelegramState, telegramMark } from "./marks.ts";
import { telegramSwitchAddress } from "./project-paths.ts";
import type { TimeText } from "./time-text.ts";

const CONNECT_SENTENCE = html`Connect it with <code>bash tools/telegram.sh connect</code>, from any folder of the repository.`;

// The line of the Activity page that says how Telegram stands for a project:
// a mark, the time since which it was not reached, the switch that turns it
// and the bot, or how to connect it. Not connected and off, it has no switch.
export class TelegramLine {
	readonly #times: TimeText;
	readonly #project: string;

	constructor(times: TimeText, project: string) {
		this.#times = times;
		this.#project = project;
	}

	render(telegram: TelegramAnswer): Html {
		return html`<div class="tg">${telegramMark(stateOf(telegram))}${this.#notReachedSince(telegram)}${this.#switch(telegram)}${lastPart(telegram)}</div>`;
	}

	// The answer has notReachedSince only while the project is connected and on.
	#notReachedSince({ notReachedSince }: TelegramAnswer): Html {
		if (notReachedSince === undefined) {
			return html``;
		}
		return html` since ${clockHtml(this.#times.clockTime(notReachedSince), "unreached")}`;
	}

	// The script of telegramSwitchScript() sends what its attributes say.
	#switch({ connected, on }: TelegramAnswer): Html {
		if (!connected && !on) {
			return html``;
		}
		const turn = on ? "Turn off" : "Turn on";
		return html` <button class="switch${on ? " on" : ""}" role="switch" aria-checked="${String(on)}" title="${turn}" aria-label="${turn}" data-telegram-address="${telegramSwitchAddress(this.#project)}" data-telegram-on="${String(!on)}"><span class="knob"></span></button>`;
	}
}

function stateOf({
	connected,
	on,
	notReachedSince,
}: TelegramAnswer): TelegramState {
	if (!connected) {
		return "not-connected";
	}
	if (!on) {
		return "off";
	}
	return notReachedSince === undefined ? "on" : "not-reached";
}

function lastPart(telegram: TelegramAnswer): Html {
	if (!telegram.connected) {
		return html` <span class="muted">${CONNECT_SENTENCE}</span>`;
	}
	return html` <span class="muted">via @${telegram.bot}</span>`;
}
