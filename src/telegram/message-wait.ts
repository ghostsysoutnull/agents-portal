import type { Clock } from "../record/clock.ts";
import { resultOf, UPDATES_FAILURES } from "./call-failures.ts";
import { ConnectFailedError } from "./connect-failed-error.ts";
import type { Conversation } from "./conversation.ts";
import type { Sender, TelegramApi, Update } from "./telegram-api.ts";

// The chat the human said is theirs, and their account as it was shown.
export type HumanChat = {
	readonly chatId: number;
	readonly account: string;
};

// The chat the human said is theirs, and the offset past every update read
// by then, the human's message among them.
export type FoundChat = HumanChat & { readonly readPoint: number };

export type MessageWaitSetup = {
	readonly api: TelegramApi;
	readonly conversation: Conversation;
	readonly clock: Clock;
	// How long it waits for a message that counts: 2 minutes for the command.
	readonly messageWait: Temporal.Duration;
	// The most it asks Telegram to hold one call open: 20 seconds.
	readonly pollWait: Temporal.Duration;
};

// Waits for a private message from a human and asks whether it was them. A
// "no" starts the wait anew, for as long as messages come.
export class MessageWait {
	readonly #setup: MessageWaitSetup;
	#offset: number | undefined;
	#deadline = Temporal.Instant.fromEpochMilliseconds(0);

	constructor(setup: MessageWaitSetup, offset: number | undefined) {
		this.#setup = setup;
		this.#offset = offset;
	}

	async getHumanChat(): Promise<FoundChat> {
		this.#startAnew();
		for (;;) {
			if (this.#isOver()) {
				throw new ConnectFailedError("No message came in 2 minutes.");
			}
			const chat = await this.#findHumanChatIn(await this.#nextUpdates());
			// The offset is past the answer the chat was found in.
			if (chat !== undefined && this.#offset !== undefined) {
				return { ...chat, readPoint: this.#offset };
			}
		}
	}

	#startAnew(): void {
		this.#deadline = this.#setup.clock.now().add(this.#setup.messageWait);
	}

	#isOver(): boolean {
		return this.#timeLeft().sign <= 0;
	}

	#timeLeft(): Temporal.Duration {
		return this.#setup.clock.now().until(this.#deadline);
	}

	async #nextUpdates(): Promise<Update[]> {
		const ending = await this.#setup.api.getUpdates({
			offset: this.#offset,
			timeout: this.#timeoutSeconds(),
			allowed_updates: ["message"],
		});
		const updates = resultOf(ending, UPDATES_FAILURES);
		const last = updates.at(-1);
		if (last !== undefined) {
			this.#offset = last.update_id + 1;
		}
		return updates;
	}

	#timeoutSeconds(): number {
		const { pollWait } = this.#setup;
		const timeLeft = this.#timeLeft();
		const shorter =
			Temporal.Duration.compare(timeLeft, pollWait) < 0 ? timeLeft : pollWait;
		return Math.ceil(shorter.total("seconds"));
	}

	// The updates left in the answer once the human said yes are dropped.
	async #findHumanChatIn(updates: Update[]): Promise<HumanChat | undefined> {
		for (const update of updates) {
			const chat = humanChatOf(update);
			if (chat !== undefined && (await this.#isTheHuman(chat))) {
				return chat;
			}
		}
		return undefined;
	}

	async #isTheHuman({ account }: HumanChat): Promise<boolean> {
		const { conversation } = this.#setup;
		if (
			await conversation.isYes(
				`A message came from ${account}. Is this you? [y/N] `,
			)
		) {
			return true;
		}
		conversation.say("Left out.");
		this.#startAnew();
		return false;
	}
}

// Only a private message from a human counts.
function humanChatOf({ message }: Update): HumanChat | undefined {
	if (message?.chat.type !== "private" || message.from?.is_bot !== false) {
		return undefined;
	}
	return { chatId: message.chat.id, account: accountOf(message.from) };
}

function accountOf({ first_name, last_name, username }: Sender): string {
	const lastName = last_name === undefined ? "" : ` ${last_name}`;
	const userName = username === undefined ? "" : ` (@${username})`;
	return `${first_name}${lastName}${userName}`;
}
