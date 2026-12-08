import type { Logger } from "../logging/logger.ts";
import type { ActivityAnswer } from "../pages/activity-answer.ts";
import type { RestApi } from "../pages/pages.ts";
import { activityPath } from "../pages/project-paths.ts";
import type { Connection } from "./connection.ts";
import type { KeptQuestions } from "./kept-questions.ts";
import type { KeptSends } from "./kept-sends.ts";
import {
	findFinalRefusal,
	isReached,
	type NotReachedTimes,
} from "./not-reached-times.ts";
import { ProjectPass } from "./project-pass.ts";
import { QuestionPass, type QuestionPassTools } from "./question-pass.ts";
import { readAnswer } from "./rest-answer.ts";
import { SendingLog } from "./sending-log.ts";
import {
	type CallEnding,
	TELEGRAM_REPLY_WAIT,
	TelegramApi,
} from "./telegram-api.ts";
import { TelegramChat } from "./telegram-chat.ts";
import type { TelegramSetup } from "./telegram-setup.ts";
import { TelegramTries } from "./telegram-tries.ts";
import type { ProjectName } from "./what-happened-text.ts";

// What GET /projects answers, as the sender reads it: the projects in the
// order they were created.
type ProjectsAnswer = {
	readonly projects: readonly ProjectName[];
};

export type TelegramSenderSetup = {
	readonly api: RestApi;
	readonly telegram: TelegramSetup;
	readonly kept: KeptSends;
	readonly keptQuestions: KeptQuestions;
	readonly notReached: NotReachedTimes;
	readonly logger: Logger;
};

// A project in a pass: its Activity answer, and the chat it is sent to.
type ProjectInPass = {
	readonly project: ProjectName;
	readonly answer: ActivityAnswer;
	readonly chat: TelegramChat;
};

// The pass of a project's messages for what happens, and the chat they go to.
type PassOfProject = {
	readonly project: ProjectName;
	readonly pass: ProjectPass;
	readonly chat: TelegramChat;
};

// Sends what happens in each project whose switch is on to the connection's
// chat, and then the project's questions. It is a reader of the API, as a
// page is: it reads the list of projects, and the Activity answer and the
// questions of each, inside the process.
export class TelegramSender {
	readonly #api: RestApi;
	readonly #telegram: TelegramSetup;
	readonly #kept: KeptSends;
	readonly #log: SendingLog;
	readonly #tries: TelegramTries;
	readonly #questionTools: QuestionPassTools;

	constructor(setup: TelegramSenderSetup) {
		this.#api = setup.api;
		this.#telegram = setup.telegram;
		this.#kept = setup.kept;
		this.#log = new SendingLog(setup.logger);
		this.#tries = new TelegramTries(setup.notReached, this.#log);
		this.#questionTools = {
			api: setup.api,
			kept: setup.keptQuestions,
			tries: this.#tries,
			log: this.#log,
		};
	}

	// With no connection nothing more is read, sent or written. A fault in one
	// project's pass is logged, and the pass goes on with the next project.
	async pass(): Promise<void> {
		const reading = this.#telegram.connectionFile.read();
		if (reading.kind !== "connected") {
			return;
		}
		const chat = this.#chatOf(reading.connection);
		const { projects } = await readAnswer<ProjectsAnswer>(
			this.#api,
			"/projects",
		);
		for (const project of projects) {
			await this.#passProjectSafely(project, chat);
		}
	}

	#chatOf({ token, chat, bot }: Connection): TelegramChat {
		const api = new TelegramApi({
			apiUrl: this.#telegram.apiUrl,
			token,
			replyWait: TELEGRAM_REPLY_WAIT,
		});
		return new TelegramChat(api, { bot, chat });
	}

	async #passProjectSafely(
		project: ProjectName,
		chat: TelegramChat,
	): Promise<void> {
		try {
			await this.#passProject(project, chat);
		} catch (error) {
			this.#log.passFailed(project.key, error);
		}
	}

	// The questions are not taken when the message for what happens did not
	// reach Telegram. A project whose switch is off still has the messages of
	// its questions changed.
	async #passProject(project: ProjectName, chat: TelegramChat): Promise<void> {
		const answer = await readAnswer<ActivityAnswer>(
			this.#api,
			activityPath(project.key),
		);
		const ending = await this.#sendWhatHappened({ project, answer, chat });
		if (ending !== undefined && !isReached(ending)) {
			return;
		}
		await new QuestionPass({
			...this.#questionTools,
			project: project.key,
			chat,
			isOn: answer.telegram.onSince !== undefined,
		}).run();
	}

	// Undefined when no call is made: the switch is off, or there is nothing
	// to say. A project whose switch is off is passed over, and what is kept
	// of it stays.
	async #sendWhatHappened({
		project,
		answer,
		chat,
	}: ProjectInPass): Promise<CallEnding<unknown> | undefined> {
		// It has onSince exactly when its switch is on.
		const { onSince } = answer.telegram;
		if (onSince === undefined) {
			return undefined;
		}
		const pass = new ProjectPass({
			project,
			answer,
			onSince: Temporal.Instant.from(onSince),
			kept: this.#kept.find(project.key),
		});
		return this.#sendPassMessage({ project, pass, chat });
	}

	// Nothing is kept when Telegram is not reached, so that the next pass
	// finds the same entries new. A refused message is left out, and the next
	// ones are still sent.
	async #sendPassMessage({
		project,
		pass,
		chat,
	}: PassOfProject): Promise<CallEnding<unknown> | undefined> {
		const message = pass.findMessage();
		if (message === undefined) {
			this.#kept.keepQuietPass(project.key, pass.keptAfter());
			return undefined;
		}
		const ending = await chat.send(message);
		this.#noteEnding(project.key, ending);
		if (isReached(ending)) {
			this.#kept.keepAfterCall(project.key, pass.keptAfter());
		}
		return ending;
	}

	#noteEnding(project: string, ending: CallEnding<unknown>): void {
		this.#tries.note(project, ending);
		const refusal = findFinalRefusal(ending);
		if (refusal !== undefined) {
			this.#log.refused(project, refusal);
		}
	}
}
