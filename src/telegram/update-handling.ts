import type { ReadingLog } from "./reading-log.ts";
import type { TapAnswering } from "./tap-answering.ts";
import type {
	CallEnding,
	ReadUpdate,
	Tap,
	TelegramApi,
} from "./telegram-api.ts";
import type { TypedAnswering } from "./typed-answering.ts";

export type UpdateHandlingSetup = {
	// The connection's bot, as the round read it.
	readonly api: TelegramApi;
	// The connection's chat: a private chat's number is the human's own.
	readonly chat: number;
	readonly taps: TapAnswering;
	readonly typed: TypedAnswering;
	readonly log: ReadingLog;
};

// Handles the updates of one round of the reader, through the connection it
// read. Only the connected chat is heard: anything else gets no call.
export class UpdateHandling {
	readonly #api: TelegramApi;
	readonly #chat: number;
	readonly #taps: TapAnswering;
	readonly #typed: TypedAnswering;
	readonly #log: ReadingLog;

	constructor(setup: UpdateHandlingSetup) {
		this.#api = setup.api;
		this.#chat = setup.chat;
		this.#taps = setup.taps;
		this.#typed = setup.typed;
		this.#log = setup.log;
	}

	// The call that answers is made once: one that fails is logged and not
	// made again.
	async handle(update: ReadUpdate): Promise<void> {
		const ending = await this.#reply(update);
		if (ending !== undefined && ending.kind !== "answered") {
			this.#log.replyNotTaken(update.update_id, ending);
		}
	}

	// Undefined when no call is made. A tap counts when the account that made
	// it is the chat's, and a message when it is in the chat.
	#reply({
		update_id,
		message,
		callback_query,
	}: ReadUpdate): Promise<CallEnding<unknown>> | undefined {
		if (callback_query?.from.id === this.#chat) {
			return this.#answerTap(callback_query, update_id);
		}
		if (message?.chat.id === this.#chat) {
			const line = this.#typed.answerTo(message);
			return line === undefined
				? undefined
				: this.#api.sendMessageSilently(this.#chat, line);
		}
		return undefined;
	}

	// A tap on an option of the rows changes the buttons before the tap is
	// answered: that call's failure is logged by the tap's answering.
	async #answerTap(tap: Tap, updateId: number): Promise<CallEnding<unknown>> {
		return this.#api.answerCallbackQuery(
			await this.#taps.answerTo(tap, updateId),
		);
	}
}
