import type { Logger } from "../logging/logger.ts";
import type { ActivityAnswer } from "../pages/activity-answer.ts";
import type { RestApi } from "../pages/pages.ts";
import { activityPath } from "../pages/project-paths.ts";
import type { Connection } from "./connection.ts";
import type { KeptSends } from "./kept-sends.ts";
import { isReached, type NotReachedTimes } from "./not-reached-times.ts";
import { ProjectPass } from "./project-pass.ts";
import { SendingLog } from "./sending-log.ts";
import {
	type CallEnding,
	TELEGRAM_REPLY_WAIT,
	TelegramApi,
} from "./telegram-api.ts";
import { TelegramChat } from "./telegram-chat.ts";
import type { TelegramSetup } from "./telegram-setup.ts";

// What GET /projects answers, as the sender reads it: the projects in the
// order they were created.
type ProjectsAnswer = {
	readonly projects: readonly { readonly key: string }[];
};

export type TelegramSenderSetup = {
	readonly api: RestApi;
	readonly telegram: TelegramSetup;
	readonly kept: KeptSends;
	readonly notReached: NotReachedTimes;
	readonly logger: Logger;
};

// Sends what happens in each project whose switch is on to the connection's
// chat. It is a reader of the API, as a page is: it reads the list of
// projects and the Activity answer of each inside the process.
export class TelegramSender {
	readonly #api: RestApi;
	readonly #telegram: TelegramSetup;
	readonly #kept: KeptSends;
	readonly #notReached: NotReachedTimes;
	readonly #log: SendingLog;

	constructor({
		api,
		telegram,
		kept,
		notReached,
		logger,
	}: TelegramSenderSetup) {
		this.#api = api;
		this.#telegram = telegram;
		this.#kept = kept;
		this.#notReached = notReached;
		this.#log = new SendingLog(logger);
	}

	// With no connection nothing more is read, sent or written. A fault in one
	// project's pass is logged, and the pass goes on with the next project.
	async pass(): Promise<void> {
		const reading = this.#telegram.connectionFile.read();
		if (reading.kind !== "connected") {
			return;
		}
		const chat = this.#chatOf(reading.connection);
		const { projects } = await this.#read<ProjectsAnswer>("/projects");
		for (const { key } of projects) {
			await this.#passProjectSafely(key, chat);
		}
	}

	#chatOf({ token, chat }: Connection): TelegramChat {
		const bot = new TelegramApi({
			apiUrl: this.#telegram.apiUrl,
			token,
			replyWait: TELEGRAM_REPLY_WAIT,
		});
		return new TelegramChat(bot, chat);
	}

	async #passProjectSafely(project: string, chat: TelegramChat): Promise<void> {
		try {
			await this.#passProject(project, chat);
		} catch (error) {
			this.#log.passFailed(project, error);
		}
	}

	// A project whose switch is off is passed over, and what is kept of it
	// stays. Nothing is kept when Telegram is not reached, so that the next
	// pass finds the same entries new.
	async #passProject(project: string, chat: TelegramChat): Promise<void> {
		const answer = await this.#read<ActivityAnswer>(activityPath(project));
		// It has onSince exactly when its switch is on.
		const { onSince } = answer.telegram;
		if (onSince === undefined) {
			return;
		}
		const pass = new ProjectPass({
			project,
			answer,
			onSince: Temporal.Instant.from(onSince),
			kept: this.#kept.find(project),
		});
		const message = pass.findMessage();
		if (message === undefined) {
			this.#kept.keepQuietPass(project, pass.keptAfter());
			return;
		}
		const ending = await chat.send(message);
		this.#notReached.noteTry(project, ending);
		this.#logEnding(project, ending);
		if (isReached(ending)) {
			this.#kept.keepAfterCall(project, pass.keptAfter());
		}
	}

	// A refused message is left out, and the next ones are still sent.
	// An answered call is always reached: its kind is looked at for the type.
	#logEnding(project: string, ending: CallEnding<unknown>): void {
		if (ending.kind !== "answered" && !isReached(ending)) {
			this.#log.notReached(project, ending);
			return;
		}
		this.#log.reached(project);
		if (ending.kind === "refused") {
			this.#log.refused(project, ending);
		}
	}

	async #read<Answer>(path: string): Promise<Answer> {
		const response = await this.#api.request(path);
		if (!response.ok) {
			throw new Error(`The REST API answered ${path} with ${response.status}`);
		}
		return (await response.json()) as Answer;
	}
}
