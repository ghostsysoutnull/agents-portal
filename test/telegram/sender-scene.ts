import type { TestContext } from "node:test";
import type { RestApi } from "../../src/pages/pages.ts";
import { KeptSends } from "../../src/telegram/kept-sends.ts";
import type { SentFile } from "../../src/telegram/sent-file.ts";
import { TelegramSender } from "../../src/telegram/telegram-sender.ts";
import type { Portal } from "../api/portal.ts";
import {
	answered,
	type StandInTelegram,
	type TelegramCall,
	type TelegramReply,
} from "./stand-in-telegram.ts";
import { TelegramPortal } from "./telegram-portal.ts";

const SENT = answered({ message_id: 1 });

// What the stand-in answers now; a test changes it between passes.
type Replies = { now: TelegramReply };

// A connected portal of TelegramPortal, with the projects AP and XY and the
// session 1 of AP at noon, a stand-in for Telegram that answers as the test
// says, and a sender over the portal's REST API and the file of what was
// sent, in the folder of the test.
export class SenderScene {
	readonly portal: Portal;
	readonly telegram: StandInTelegram;
	readonly #telegramPortal: TelegramPortal;
	readonly #replies: Replies;
	#sender: TelegramSender;

	private constructor(telegramPortal: TelegramPortal, replies: Replies) {
		this.#telegramPortal = telegramPortal;
		this.#replies = replies;
		this.portal = telegramPortal.portal;
		this.telegram = telegramPortal.telegram;
		this.#sender = this.#newSender(this.portal.restApi());
	}

	static async start(context: TestContext): Promise<SenderScene> {
		const replies: Replies = { now: SENT };
		const telegramPortal = await TelegramPortal.start(
			context,
			() => replies.now,
		);
		telegramPortal.connect();
		return new SenderScene(telegramPortal, replies);
	}

	// From now on the stand-in answers so.
	replyWith(reply: TelegramReply): void {
		this.#replies.now = reply;
	}

	replyAsSent(): void {
		this.#replies.now = SENT;
	}

	sentFile(): SentFile {
		return this.#telegramPortal.sentFile();
	}

	disconnect(): void {
		this.#telegramPortal.disconnect();
	}

	connect(): void {
		this.#telegramPortal.connect();
	}

	writeUnreadableConnection(): void {
		this.#telegramPortal.writeUnreadableFile();
	}

	// The switch's own message is forgotten, so that a test sees only what the
	// sender sends.
	async turnOn(project = "AP"): Promise<void> {
		await this.portal.post(`/projects/${project}/telegram`, { on: true });
		this.forgetCalls();
	}

	async turnOff(project = "AP"): Promise<void> {
		await this.portal.post(`/projects/${project}/telegram`, { on: false });
		this.forgetCalls();
	}

	async pass(): Promise<void> {
		await this.#sender.pass();
	}

	// As after a restart: what is kept is read from the file anew. A test may
	// hand the sender an API of its own, such as one that fails. The times
	// since when Telegram is not reached stay the portal's.
	makeSenderAnew(api = this.portal.restApi()): void {
		this.#sender = this.#newSender(api);
	}

	// The messages sent since the calls were last forgotten, oldest first.
	messages(): readonly TelegramCall["body"][] {
		return this.telegram.callsOf("sendMessage").map(({ body }) => body);
	}

	sentTexts(): readonly string[] {
		return this.messages().map(({ text }) => text);
	}

	forgetCalls(): void {
		this.telegram.calls.length = 0;
	}

	// The lines the portal logged, without their clock time.
	loggedLines(): readonly string[] {
		return this.portal.loggedLines().map((line) => line.replace(/^\S+ /, ""));
	}

	#newSender(api: RestApi): TelegramSender {
		const logger = this.portal.logger();
		return new TelegramSender({
			api,
			telegram: {
				connectionFile: this.#telegramPortal.connectionFile(),
				apiUrl: this.telegram.url(),
			},
			kept: new KeptSends(this.sentFile(), logger),
			notReached: this.portal.notReached(),
			logger,
		});
	}
}
