import type { Message } from "./project-pass.ts";
import type { CallEnding, TelegramApi } from "./telegram-api.ts";

// The connection's chat, reached as its bot.
export class TelegramChat {
	readonly #bot: TelegramApi;
	readonly #chat: number;

	constructor(bot: TelegramApi, chat: number) {
		this.#bot = bot;
		this.#chat = chat;
	}

	send({ text, rings }: Message): Promise<CallEnding<unknown>> {
		return rings
			? this.#bot.sendMessage(this.#chat, text)
			: this.#bot.sendMessageSilently(this.#chat, text);
	}
}
