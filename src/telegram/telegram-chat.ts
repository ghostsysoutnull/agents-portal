import type { Message } from "./project-pass.ts";
import type {
	CallEnding,
	MessageBody,
	MessageChange,
	TelegramApi,
} from "./telegram-api.ts";

// A chat, and the bot's user name it is reached through.
export type ChatOfBot = { readonly bot: string; readonly chat: number };

// The connection's chat, reached as its bot.
export class TelegramChat {
	readonly #api: TelegramApi;
	readonly #chatOfBot: ChatOfBot;

	constructor(api: TelegramApi, chatOfBot: ChatOfBot) {
		this.#api = api;
		this.#chatOfBot = chatOfBot;
	}

	// Which chat of which bot this is, as what is kept of a question names it.
	chatOfBot(): ChatOfBot {
		return this.#chatOfBot;
	}

	send({ text, entities, rings }: Message): Promise<CallEnding<unknown>> {
		return rings
			? this.#api.sendMessage(this.#chatOfBot.chat, text, entities)
			: this.#api.sendMessageSilently(this.#chatOfBot.chat, text, entities);
	}

	// Answered with the message's id, undefined when Telegram gave none.
	sendQuestion(body: MessageBody): Promise<CallEnding<number | undefined>> {
		return this.#api.sendQuestion(this.#chatOfBot.chat, body);
	}

	change(change: MessageChange): Promise<CallEnding<unknown>> {
		return this.#api.editMessageText(this.#chatOfBot.chat, change);
	}
}
