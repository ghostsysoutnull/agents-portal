import { rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import { Portal } from "../api/portal.ts";
import {
	answered,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import { BOT, KEY, TelegramScene } from "./telegram-scene.ts";

export const CHAT = 4242;

const SENT = answered({ message_id: 1 });

// A portal handed a connection's file in a folder of its own and a stand-in
// for Telegram, with the projects AP and XY and the session 1 of AP, opened
// at noon. The file is not there until the test connects. Everything is
// stopped and removed when the test ends.
export class TelegramPortal {
	readonly portal: Portal;
	readonly telegram: StandInTelegram;
	readonly #scene: TelegramScene;

	private constructor(scene: TelegramScene, telegram: StandInTelegram) {
		this.#scene = scene;
		this.telegram = telegram;
		this.portal = new Portal(new DatabaseSync(":memory:"), {
			connectionFile: new ConnectionFile(scene.connectionFile),
			apiUrl: telegram.url(),
		});
	}

	static async start(
		context: TestContext,
		answer: TelegramAnswering = () => SENT,
	): Promise<TelegramPortal> {
		const telegram = await StandInTelegram.start(answer);
		const scene = new TelegramScene();
		context.after(async () => {
			await telegram.stop();
			scene.remove();
		});
		const portal = new TelegramPortal(scene, telegram);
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

	connect(): void {
		new ConnectionFile(this.#scene.connectionFile).write({
			token: KEY,
			chat: CHAT,
			bot: BOT,
			account: "Anna",
		});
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
