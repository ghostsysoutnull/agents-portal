import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord, type TelegramAssembly } from "../../src/main.ts";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import { QuestionFile } from "../../src/telegram/question-file.ts";
import { ReadPointFile } from "../../src/telegram/read-point-file.ts";
import { SentFile } from "../../src/telegram/sent-file.ts";
import { CHAT } from "../telegram/telegram-portal.ts";
import { BOT, KEY, TelegramScene } from "../telegram/telegram-scene.ts";
import {
	type Answer,
	noon,
	Portal,
	type PortalTiming,
	task,
} from "./portal.ts";

const API_CALLER = { kind: "api" } as const;

// Never used: no test here turns the switch through its address, and the
// sending to and the reading from Telegram are not started.
const NO_TELEGRAM_ADDRESS = "";

// Between the sender's passes, and the reader's rounds.
const TELEGRAM_WAIT = Temporal.Duration.from({ seconds: 5 });

export type WaitCall = RequestInit & { readonly project?: string };

export type LoggedEvent = {
	readonly kind: string;
	readonly actor: object;
	readonly details: object;
};

// A portal with the project AP, its tasks AP-1 and AP-2, and its sessions 1
// and 2, opened at noon, with Telegram on for AP. It is handed the
// connection's file of a folder of its own, which is not there until the test
// connects, or no Telegram at all. A second record over its database answers
// on Telegram, which no address does yet. It turns the switch too, though the
// switch has its address: so no message is sent to Telegram, and a portal
// with no Telegram, whose address refuses to turn on, can be on.
export class QuestionPortal {
	readonly portal: Portal;
	readonly #record: PortalRecord;
	readonly #scene = new TelegramScene();
	#now = noon;

	private constructor(withTelegram: boolean, timing: PortalTiming) {
		const database = new DatabaseSync(":memory:");
		this.portal = new Portal(
			database,
			withTelegram ? { telegram: this.#telegramAssembly(), ...timing } : timing,
		);
		this.#record = assembleRecord(
			database,
			{ now: () => this.#now },
			timing.silenceLimit,
		);
	}

	// With the lengths of time the test gives, and the real ones else.
	static async start(
		context: TestContext,
		timing: PortalTiming = {},
	): Promise<QuestionPortal> {
		return QuestionPortal.#started(context, true, timing);
	}

	// A portal put together with no Telegram.
	static async startWithoutTelegram(
		context: TestContext,
	): Promise<QuestionPortal> {
		return QuestionPortal.#started(context, false, {});
	}

	static async #started(
		context: TestContext,
		withTelegram: boolean,
		timing: PortalTiming,
	): Promise<QuestionPortal> {
		const scene = new QuestionPortal(withTelegram, timing);
		context.after(() => scene.#scene.remove());
		await scene.#createProject();
		scene.turnTelegram(true);
		return scene;
	}

	// The connection of the switch's tests.
	connect(): void {
		new ConnectionFile(this.#scene.connectionFile).write({
			token: KEY,
			chat: CHAT,
			bot: BOT,
			account: "Anna",
		});
	}

	writeUnreadableFile(): void {
		writeFileSync(this.#scene.connectionFile, "not JSON");
	}

	turnTelegram(on: boolean, project = "AP"): void {
		this.#record.telegramSwitch.turn({ project, on }, API_CALLER);
	}

	answerOnTelegram(question: number, answer: string): void {
		this.#record.questions.answerOnTelegram({
			project: "AP",
			question,
			answer,
		});
	}

	// Moves the clock of the portal and of the second record to so many
	// minutes after noon.
	atMinute(minutes: number): void {
		this.portal.atMinute(minutes);
		this.#now = noon.add({ minutes });
	}

	async ask(body: object): Promise<Answer> {
		return this.portal.post("/projects/AP/questions", body);
	}

	async answer(question: number | string, body: object): Promise<Answer> {
		return this.portal.post(`/projects/AP/questions/${question}/answer`, body);
	}

	// As the Activity page's dialog answers a question of AP.
	async answerOnPage(question: number | string, body: object): Promise<Answer> {
		return this.portal.post(
			`/projects/AP/questions/${question}/answer-on-page`,
			body,
		);
	}

	// The waiting address of a question of AP, or of the project given, as
	// the waiting script asks it. A test may change what is sent, or hang up
	// through a signal.
	async wait(
		question: number | string,
		{ project = "AP", ...changed }: WaitCall = {},
	): Promise<Answer> {
		return this.portal.request(
			`http://127.0.0.1:4270/api/projects/${project}/questions/${question}/wait`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{}",
				...changed,
			},
		);
	}

	async events(): Promise<LoggedEvent[]> {
		const { body } = await this.portal.get("/projects/AP/events");
		return body.events.map(({ kind, actor, details }: LoggedEvent) => ({
			kind,
			actor,
			details,
		}));
	}

	// The events added since the events read before, by their kind and actor.
	async kindsAfter(before: readonly LoggedEvent[]): Promise<object[]> {
		const events = await this.events();
		return events
			.slice(before.length)
			.map(({ kind, actor }) => ({ kind, actor }));
	}

	#telegramAssembly(): TelegramAssembly {
		return {
			connectionFile: new ConnectionFile(this.#scene.connectionFile),
			apiUrl: NO_TELEGRAM_ADDRESS,
			sentFile: SentFile.besideRecord(this.#scene.databaseFile),
			questionFile: QuestionFile.besideRecord(this.#scene.databaseFile),
			readPointFile: ReadPointFile.besideRecord(this.#scene.databaseFile),
			passWait: TELEGRAM_WAIT,
			roundWait: TELEGRAM_WAIT,
		};
	}

	async #createProject(): Promise<void> {
		await this.portal.post("/projects", { key: "AP", name: "Agents Portal" });
		await this.portal.post("/projects/AP/items", task("The first task"));
		await this.portal.post("/projects/AP/items", task("The second task"));
		await this.portal.post("/projects/AP/lead", { agent: "Claude Code" });
		await this.portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
}
