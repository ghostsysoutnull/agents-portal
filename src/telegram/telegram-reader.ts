import type { Logger } from "../logging/logger.ts";
import type { Projects } from "../record/projects.ts";
import type { Questions } from "../record/questions.ts";
import type { TelegramSwitch } from "../record/telegram-switch.ts";
import { ChoiceMarking } from "./choice-marking.ts";
import type { Connection } from "./connection.ts";
import type { KeptQuestions } from "./kept-questions.ts";
import type { KeptReadPoint } from "./kept-read-point.ts";
import { QuestionLookup } from "./question-lookup.ts";
import { ReadingLog } from "./reading-log.ts";
import { TapAnswering } from "./tap-answering.ts";
import { TelegramAnswers } from "./telegram-answers.ts";
import {
	type NotReached,
	READ_UPDATES,
	type ReadUpdate,
	type Refusal,
	TELEGRAM_REPLY_WAIT,
	TelegramApi,
	type UpdatesRequest,
} from "./telegram-api.ts";
import type { TelegramSetup } from "./telegram-setup.ts";
import { TypedAnswering } from "./typed-answering.ts";
import { UpdateHandling } from "./update-handling.ts";

// In whole seconds: how long Telegram holds the reader's call open for an
// update.
const HELD_FOR_SECONDS = 50;

// When the next round of the reader starts: at once after a call that was
// answered, and after the wait otherwise.
export type NextRound = "at once" | "after the wait";

// What the reader reads and writes in the record directly: no address writes
// an answer from Telegram.
export type ReaderRecord = {
	readonly projects: Pick<Projects, "getAll">;
	readonly telegramSwitch: Pick<TelegramSwitch, "isOn" | "onSince">;
	readonly questions: Pick<Questions, "getAll" | "answerOnTelegram">;
};

export type TelegramReaderSetup = {
	readonly telegram: TelegramSetup;
	readonly record: ReaderRecord;
	// Shared with the sender, which keeps the questions' messages.
	readonly keptQuestions: KeptQuestions;
	readonly keptReadPoint: KeptReadPoint;
	readonly logger: Logger;
};

// Reads what the human writes to the bot, one round at a time, while the
// portal is connected and a project's switch is on: a tap or a typed message
// answers a question.
export class TelegramReader {
	readonly #telegram: TelegramSetup;
	readonly #record: ReaderRecord;
	readonly #keptQuestions: KeptQuestions;
	readonly #keptReadPoint: KeptReadPoint;
	readonly #log: ReadingLog;
	readonly #lookup: QuestionLookup;
	readonly #answers: TelegramAnswers;

	constructor(setup: TelegramReaderSetup) {
		this.#telegram = setup.telegram;
		this.#record = setup.record;
		this.#keptQuestions = setup.keptQuestions;
		this.#keptReadPoint = setup.keptReadPoint;
		this.#log = new ReadingLog(setup.logger);
		this.#lookup = new QuestionLookup(setup.record);
		this.#answers = new TelegramAnswers(setup.record);
	}

	// The round goes by the connection it read first, though the file changes
	// meanwhile. A call the signal ended is not logged.
	async round(signal: AbortSignal): Promise<NextRound> {
		const connection = this.#findConnectionToRead();
		if (connection === undefined) {
			return "after the wait";
		}
		const api = this.#apiOf(connection);
		const ending = await api.readUpdates(this.#requestFor(connection), signal);
		if (signal.aborted) {
			return "after the wait";
		}
		if (ending.kind !== "answered") {
			this.#noteFailure(connection, ending);
			return "after the wait";
		}
		this.#log.answered();
		await this.#handleAll(ending.result, { api, connection });
		return "at once";
	}

	// Undefined with no connection, a file that cannot be read, or no
	// project's switch on.
	#findConnectionToRead(): Connection | undefined {
		const reading = this.#telegram.connectionFile.read();
		if (reading.kind !== "connected" || !this.#isAnySwitchOn()) {
			return undefined;
		}
		return reading.connection;
	}

	#isAnySwitchOn(): boolean {
		return this.#record.projects
			.getAll()
			.some(({ key }) => this.#record.telegramSwitch.isOn(key));
	}

	#apiOf({ token }: Connection): TelegramApi {
		return new TelegramApi({
			apiUrl: this.#telegram.apiUrl,
			token,
			replyWait: TELEGRAM_REPLY_WAIT,
		});
	}

	#requestFor({ bot }: Connection): UpdatesRequest {
		return {
			offset: this.#keptReadPoint.findOffset(bot),
			timeout: HELD_FOR_SECONDS,
			allowed_updates: READ_UPDATES,
		};
	}

	// A disconnect, or a disconnect and a connect to another bot, ended the
	// call: that is no failure of the reading.
	#noteFailure({ bot }: Connection, failure: NotReached | Refusal): void {
		const reading = this.#telegram.connectionFile.read();
		if (reading.kind === "connected" && reading.connection.bot === bot) {
			this.#log.failed(failure);
		}
	}

	// In the order given, each kept once it is handled, before the next.
	async #handleAll(
		updates: readonly ReadUpdate[],
		round: RoundConnection,
	): Promise<void> {
		const handling = this.#handlingOf(round);
		for (const update of updates) {
			await handling.handle(update);
			this.#keptReadPoint.keep(round.connection.bot, update.update_id);
		}
	}

	#handlingOf({ api, connection }: RoundConnection): UpdateHandling {
		const { bot, chat } = connection;
		const answering = {
			lookup: this.#lookup,
			answers: this.#answers,
			keptQuestions: this.#keptQuestions,
			chatOfBot: { bot, chat },
		};
		const marking = new ChoiceMarking({ api, chat, log: this.#log });
		return new UpdateHandling({
			api,
			chat,
			taps: new TapAnswering({ ...answering, marking }),
			typed: new TypedAnswering(answering),
			log: this.#log,
		});
	}
}

// The connection a round read, and its bot's calls.
type RoundConnection = {
	readonly api: TelegramApi;
	readonly connection: Connection;
};
