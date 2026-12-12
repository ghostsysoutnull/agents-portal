import type { ReadingLog } from "./reading-log.ts";
import type {
	ButtonsChange,
	NotReached,
	Refusal,
	TelegramApi,
} from "./telegram-api.ts";

// Telegram refuses a change to the buttons a message has already, which a
// tap on the option chosen asks for.
const NOT_MODIFIED = "Bad Request: message is not modified";

const NOT_MARKED = "The choice was not marked. Tap it again.";

export type ChoiceMarkingSetup = {
	// The connection's bot, as the round read it.
	readonly api: Pick<TelegramApi, "editMessageReplyMarkup">;
	readonly chat: number;
	readonly log: ReadingLog;
};

// Changes the buttons of a question's message in the connected chat to show
// the choices a tap made. The call is made once.
export class ChoiceMarking {
	readonly #api: Pick<TelegramApi, "editMessageReplyMarkup">;
	readonly #chat: number;
	readonly #log: ReadingLog;

	constructor({ api, chat, log }: ChoiceMarkingSetup) {
		this.#api = api;
		this.#chat = chat;
		this.#log = log;
	}

	// Answers with what the bot says of it, undefined when the buttons show
	// the choices. A change that failed is logged as a reply to the update
	// that Telegram did not take.
	async mark(
		updateId: number,
		change: ButtonsChange,
	): Promise<string | undefined> {
		const ending = await this.#api.editMessageReplyMarkup(this.#chat, change);
		if (ending.kind === "answered" || isNotModified(ending)) {
			return undefined;
		}
		this.#log.replyNotTaken(updateId, ending);
		return NOT_MARKED;
	}
}

function isNotModified(ending: Refusal | NotReached): boolean {
	return (
		ending.kind === "refused" && ending.description.startsWith(NOT_MODIFIED)
	);
}
