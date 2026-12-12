import type { TestContext } from "node:test";
import { KeptReadPoint } from "../../src/telegram/kept-read-point.ts";
import type { ReadPointFile } from "../../src/telegram/read-point-file.ts";
import {
	type NextRound,
	TelegramReader,
} from "../../src/telegram/telegram-reader.ts";
import type { Answer, Portal } from "../api/portal.ts";
import { sceneWithQuestionSent } from "./question-scenes.ts";
import type { Asking, SenderScene } from "./sender-scene.ts";
import {
	answered,
	type TelegramCall,
	type TelegramReply,
} from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";

// What the bot was written: the updates, as Telegram keeps them until a call
// asks past them.
type Update = { readonly update_id: number } & Readonly<
	Record<string, unknown>
>;

// A reader over the portal's record and the sender's kept questions, beside
// the scene of the sender, and a stand-in that gives getUpdates the updates
// written to the bot from the call's offset on, as Telegram does.
export class ReaderScene {
	readonly sending: SenderScene;
	readonly portal: Portal;
	readonly #written: Update[] = [];
	#readingReply: TelegramReply | undefined;
	#duringCall: (() => void) | undefined;
	#reader: TelegramReader;

	private constructor(sending: SenderScene) {
		this.sending = sending;
		this.portal = sending.portal;
		sending.readWith((call) => this.#answerReading(call));
		this.#reader = this.#newReader();
	}

	// AP on, connected, and its session 1 holding AP-1, with question 1 asked
	// with the options A and B, or as given, and sent as message 77.
	static async withQuestionSent(
		context: TestContext,
		asking?: Asking,
	): Promise<ReaderScene> {
		return new ReaderScene(await sceneWithQuestionSent(context, asking));
	}

	// Kept by the stand-in until a call asks past it.
	write(...updates: readonly Update[]): void {
		this.#written.push(...updates);
	}

	// From now on getUpdates is answered so, whatever was written.
	readWith(reply: TelegramReply): void {
		this.#readingReply = reply;
	}

	readAsWritten(): void {
		this.#readingReply = undefined;
	}

	// The step is taken while the next getUpdates is open, before it is
	// answered, such as a disconnect.
	duringCall(step: () => void): void {
		this.#duringCall = step;
	}

	// One round, with a signal that is never given, or with the one given.
	round(signal = new AbortController().signal): Promise<NextRound> {
		return this.#reader.round(signal);
	}

	// As after a restart: what is kept is read from the files anew.
	makeReaderAnew(): void {
		this.sending.makeSenderAnew();
		this.#reader = this.#newReader();
	}

	readPointFile(): ReadPointFile {
		return this.sending.readPointFile();
	}

	// The bodies of the calls of the method, oldest first.
	bodiesOf(method: string): readonly TelegramCall["body"][] {
		return this.sending.telegram.callsOf(method).map(({ body }) => body);
	}

	// The texts the bot said in the chat.
	saidTexts(): readonly string[] {
		return this.bodiesOf("sendMessage").map(({ text }) => text);
	}

	// The question as GET /projects/{project}/questions answers it.
	async question(number: number, project = "AP"): Promise<Answer["body"]> {
		const { body } = await this.portal.get(`/projects/${project}/questions`);
		return body.questions[number - 1];
	}

	#answerReading({ body }: TelegramCall): TelegramReply {
		this.#duringCall?.();
		this.#duringCall = undefined;
		if (this.#readingReply !== undefined) {
			return this.#readingReply;
		}
		const offset: number | undefined = body.offset;
		return answered(
			this.#written.filter(
				({ update_id }) => offset === undefined || update_id >= offset,
			),
		);
	}

	#newReader(): TelegramReader {
		const { sending } = this;
		const logger = this.portal.logger();
		return new TelegramReader({
			telegram: {
				connectionFile: sending.connectionFile(),
				apiUrl: sending.telegram.url(),
			},
			record: sending.record(),
			keptQuestions: sending.keptQuestions(),
			keptReadPoint: new KeptReadPoint({
				file: this.readPointFile(),
				clock: this.portal.clock(),
				logger,
			}),
			logger,
		});
	}
}

// Telegram's date of a message written at noon of the portal's clock, in
// whole seconds.
export const NOON_DATE = 1_796_385_600;

// A tap of the human's account on a button that carries the data, or on one
// that carries none.
export function tap(
	updateId: number,
	data: string | undefined,
	from = CHAT,
): Update {
	return {
		update_id: updateId,
		callback_query: {
			id: `tap-${updateId}`,
			from: { id: from, is_bot: false, first_name: "Anna" },
			message: { message_id: 77, chat: { id: CHAT } },
			chat_instance: "1",
			...(data === undefined ? {} : { data }),
		},
	};
}

export type Typed = {
	// The message it replies to, none when it is no reply.
	readonly replyTo?: number;
	readonly date?: number;
	readonly chat?: number;
};

// A message the human typed in the connected chat at noon, or as given.
export function typed(
	updateId: number,
	text: string,
	{ replyTo, date = NOON_DATE, chat = CHAT }: Typed = {},
): Update {
	return {
		update_id: updateId,
		message: {
			message_id: 1000 + updateId,
			date,
			chat: { id: chat, type: "private" },
			from: { id: chat, is_bot: false, first_name: "Anna" },
			text,
			...(replyTo === undefined
				? {}
				: { reply_to_message: { message_id: replyTo, date } }),
		},
	};
}
