import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSettings, type Settings } from "../../src/settings.ts";
import { type ConnectWaits, connect } from "../../src/telegram/connecting.ts";
import { Conversation, type Prompt } from "../../src/telegram/conversation.ts";
import type { ExitStatus } from "../../src/telegram/exit-status.ts";
import {
	answered,
	type TelegramAnswering,
	type TelegramCall,
	type TelegramReply,
} from "./stand-in-telegram.ts";

export const SHORT_WAITS: ConnectWaits = {
	message: Temporal.Duration.from({ milliseconds: 300 }),
	poll: Temporal.Duration.from({ milliseconds: 100 }),
	reply: Temporal.Duration.from({ milliseconds: 300 }),
};

export type Stream = "output" | "error";

export type Written = { readonly stream: Stream; readonly text: string };

// What the human answers, one after the other. Past the last, the input has
// ended.
class ScriptedPrompt implements Prompt {
	readonly #answers: string[];
	readonly #scene: TelegramScene;

	constructor(answers: readonly string[], scene: TelegramScene) {
		this.#answers = [...answers];
		this.#scene = scene;
	}

	async ask(question: string): Promise<string | undefined> {
		this.#scene.written.push({ stream: "output", text: question });
		return this.#answers.shift();
	}

	askHidden(question: string): Promise<string | undefined> {
		return this.ask(question);
	}
}

// A folder of its own for the record's file and the connection's file, and
// what the commands wrote, in order.
export class TelegramScene {
	readonly written: Written[] = [];
	readonly folder = mkdtempSync(join(tmpdir(), "telegram-"));
	readonly databaseFile = join(this.folder, "portal.sqlite");
	readonly connectionFile = join(this.folder, "portal.telegram.json");

	settings(telegramApiUrl: string): Settings {
		return readSettings({
			DATABASE_FILE: this.databaseFile,
			TELEGRAM_API_URL: telegramApiUrl,
		});
	}

	conversation(answers: readonly string[] = []): Conversation {
		return new Conversation(new ScriptedPrompt(answers, this), {
			output: {
				write: (text) => this.written.push({ stream: "output", text }),
			},
			errorOutput: {
				write: (text) => this.written.push({ stream: "error", text }),
			},
		});
	}

	connect(
		telegramApiUrl: string,
		answers: readonly string[],
		waits: ConnectWaits = SHORT_WAITS,
	): Promise<ExitStatus> {
		return connect({
			conversation: this.conversation(answers),
			settings: this.settings(telegramApiUrl),
			waits,
			clock: { now: () => Temporal.Now.instant() },
		});
	}

	text(): string {
		return this.written.map(({ text }) => text).join("");
	}

	textOf(stream: Stream): string {
		return this.written
			.filter((written) => written.stream === stream)
			.map(({ text }) => text)
			.join("");
	}

	remove(): void {
		rmSync(this.folder, { recursive: true, force: true });
	}
}

export const BOT = "portal_bot";
export const KEY = "123456:secret-key-of-the-bot";

export type Sender = {
	readonly first_name: string;
	readonly last_name?: string;
	readonly username?: string;
	readonly is_bot?: boolean;
};

export const ANNA: Sender = { first_name: "Anna" };

export function privateMessage(
	updateId: number,
	sender: Sender = ANNA,
	chatId = 1000 + updateId,
): object {
	return {
		update_id: updateId,
		message: {
			message_id: updateId,
			chat: { id: chatId, type: "private" },
			from: { is_bot: false, id: chatId, ...sender },
			text: "hello",
		},
	};
}

export function groupMessage(updateId: number): object {
	return {
		update_id: updateId,
		message: {
			message_id: updateId,
			chat: { id: -500, type: "group" },
			from: { is_bot: false, id: 77, first_name: "Group" },
			text: "hello",
		},
	};
}

export type TelegramScript = {
	readonly me?: TelegramReply;
	// The answer to the call that leaves out what was written before.
	readonly earlier?: TelegramReply;
	// The answers to the calls of the wait, in order, and then no update.
	readonly waiting?: readonly TelegramReply[];
	// The answer to the call that drops what connect read, once the human
	// said yes.
	readonly dropping?: TelegramReply;
	readonly sending?: TelegramReply;
};

// A bot that knows the key, had nothing written to it before, gets the
// messages of the script while connect waits, and takes the first message.
// As Telegram does, it gives the updates written before again to every call
// whose offset does not go past them.
export function telegramOf(script: TelegramScript): TelegramAnswering {
	const waiting = [...(script.waiting ?? [])];
	const earlier = updatesIn(script.earlier);
	return (call) => {
		if (call.method === "getMe") {
			return script.me ?? answered({ id: 1, is_bot: true, username: BOT });
		}
		if (call.method === "sendMessage") {
			return script.sending ?? answered({ message_id: 1 });
		}
		if (call.body.offset === -1) {
			return script.earlier ?? answered([]);
		}
		if (isDropping(call)) {
			return script.dropping ?? answered([]);
		}
		const reply = waiting.shift() ?? answered([]);
		return fromOffset(withEarlier(earlier, reply), call.body.offset);
	};
}

// The call that drops what connect read is the one with an offset past it
// and no wait: no call of the wait asks for none.
export function isDropping({ method, body }: TelegramCall): boolean {
	return method === "getUpdates" && body.offset !== -1 && body.timeout === 0;
}

type UpdateLike = { readonly update_id: number };

function updatesIn(reply: TelegramReply | undefined): UpdateLike[] {
	return isUpdates(reply) ? reply.body.result : [];
}

function isUpdates(
	reply: TelegramReply | undefined,
): reply is { status: number; body: { result: UpdateLike[] } } {
	return (
		typeof reply === "object" &&
		"body" in reply &&
		Array.isArray((reply.body as { result?: unknown }).result)
	);
}

function withEarlier(
	earlier: UpdateLike[],
	reply: TelegramReply,
): TelegramReply {
	return isUpdates(reply)
		? answered([...earlier, ...reply.body.result])
		: reply;
}

// An update below the offset is not given again, one at or above it is.
function fromOffset(
	reply: TelegramReply,
	offset: number | undefined,
): TelegramReply {
	if (!isUpdates(reply) || offset === undefined) {
		return reply;
	}
	return answered(
		reply.body.result.filter((update) => update.update_id >= offset),
	);
}
