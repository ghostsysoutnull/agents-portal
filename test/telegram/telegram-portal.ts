import { rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { assembleRecord, type TelegramAssembly } from "../../src/main.ts";
import type { TelegramAnswer } from "../../src/record/questions.ts";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import { QuestionFile } from "../../src/telegram/question-file.ts";
import { SentFile } from "../../src/telegram/sent-file.ts";
import type { ChatOfBot } from "../../src/telegram/telegram-chat.ts";
import { Portal } from "../api/portal.ts";
import {
	answered,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { BOT, KEY, TelegramScene } from "./telegram-scene.ts";

export const CHAT = 4242;

const SENT = answered({ message_id: 1 });

// In place of the 5 seconds between passes of the sender.
const SHORT_PASS_WAIT = Temporal.Duration.from({ milliseconds: 5 });

// A portal handed a connection's file in a folder of its own and a stand-in
// for Telegram, with the projects AP and XY and the session 1 of AP, opened
// at noon. The file is not there until the test connects. Everything is
// stopped and removed when the test ends.
export class TelegramPortal {
	readonly portal: Portal;
	readonly telegram: StandInTelegram;
	readonly #scene: TelegramScene;
	readonly #database = new DatabaseSync(":memory:");
	readonly #assembly: TelegramAssembly;

	private constructor(scene: TelegramScene, telegram: StandInTelegram) {
		this.#scene = scene;
		this.telegram = telegram;
		this.#assembly = {
			connectionFile: new ConnectionFile(scene.connectionFile),
			apiUrl: telegram.url(),
			sentFile: SentFile.besideRecord(scene.databaseFile),
			questionFile: QuestionFile.besideRecord(scene.databaseFile),
			passWait: SHORT_PASS_WAIT,
		};
		this.portal = new Portal(this.#database, { telegram: this.#assembly });
	}

	static async start(
		context: TestContext,
		answer: TelegramAnswering = () => SENT,
	): Promise<TelegramPortal> {
		const telegram = await StandInTelegram.start(answer);
		const scene = new TelegramScene();
		const portal = new TelegramPortal(scene, telegram);
		context.after(async () => {
			portal.portal.telegramTimer().stop();
			await telegram.stop();
			scene.remove();
		});
		await portal.#createProjects();
		return portal;
	}

	// With the stand-in stopped before the test starts, so that nothing
	// listens at its address and Telegram is not reached at once.
	static async startUnreached(context: TestContext): Promise<TelegramPortal> {
		const portal = await TelegramPortal.start(context);
		await portal.telegram.stop();
		return portal;
	}

	// As after a restart: a portal assembled anew over the same record and
	// files, its clock at noon. Its timer is not started.
	portalAnew(): Portal {
		return new Portal(this.#database, { telegram: this.#assembly });
	}

	// To the chat and through the bot of the switch's tests, or to those
	// given.
	connect({ chat = CHAT, bot = BOT }: Partial<ChatOfBot> = {}): void {
		new ConnectionFile(this.#scene.connectionFile).write({
			token: KEY,
			chat,
			bot,
			account: "Anna",
		});
	}

	connectionFile(): ConnectionFile {
		return new ConnectionFile(this.#scene.connectionFile);
	}

	// The file of what was sent of the questions, beside the record's file.
	questionFile(): QuestionFile {
		return QuestionFile.besideRecord(this.#scene.databaseFile);
	}

	// Through a second record over the portal's database, with its clock, as
	// no address answers on Telegram yet.
	answerOnTelegram(given: TelegramAnswer): void {
		const record = assembleRecord(this.#database, this.portal.clock());
		record.questions.answerOnTelegram(given);
	}

	// The file of what was sent, beside the record's file in the folder.
	sentFile(): SentFile {
		return SentFile.besideRecord(this.#scene.databaseFile);
	}

	disconnect(): void {
		rmSync(this.#scene.connectionFile, { force: true });
	}

	writeUnreadableFile(): void {
		writeFileSync(this.#scene.connectionFile, "not JSON");
	}

	async #createProjects(): Promise<void> {
		await this.portal.post("/projects", { key: "AP", name: "Agents Portal" });
		await this.portal.post("/projects", {
			key: "XY",
			name: "Another project",
		});
		await this.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
}
