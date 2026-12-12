import type { Logger } from "../logging/logger.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";
import { KeptFileWriting } from "./kept-file-writing.ts";
import type { KeptQuestion, QuestionFile } from "./question-file.ts";
import type { ChatOfBot } from "./telegram-chat.ts";

// What was sent to Telegram of each question, in memory, which a pass and
// the reader go by, and in the file, which a restart goes on from. The file
// is read once, when it is made, so the sender and the reader share one.
export class KeptQuestions {
	readonly #file: QuestionFile;
	readonly #writing: KeptFileWriting;
	readonly #kept: Map<string, Map<number, KeptQuestion>>;

	constructor(file: QuestionFile, logger: Logger) {
		this.#file = file;
		this.#writing = new KeptFileWriting(
			logger,
			`What was sent to Telegram of the questions could not be kept: ${file.path()}`,
		);
		this.#kept = new Map(
			[...file.read()].map(([project, questions]) => [
				project,
				new Map(questions),
			]),
		);
	}

	// What is kept for another bot or another chat than these counts as
	// nothing kept. A chat alone is not enough: a private chat's number is the
	// human's, the same for every bot, and each bot numbers its messages
	// from 1.
	findInChat(
		{ project, question }: ProjectQuestion,
		{ bot, chat }: ChatOfBot,
	): KeptQuestion | undefined {
		const kept = this.#kept.get(project)?.get(question);
		return kept?.bot === bot && kept.chat === chat ? kept : undefined;
	}

	// The message of the question in the chat and through the bot, while it
	// was not changed: undefined when it was, or when none is kept.
	findUnchangedMessage(
		place: ProjectQuestion,
		chatOfBot: ChatOfBot,
	): number | undefined {
		const kept = this.findInChat(place, chatOfBot);
		return kept !== undefined && "message" in kept && !kept.changed
			? kept.message
			: undefined;
	}

	// The question whose message this is, in the chat and through the bot,
	// whether it is its newest or an older one, changed since or not.
	findByMessage(
		{ bot, chat }: ChatOfBot,
		message: number,
	): ProjectQuestion | undefined {
		for (const [project, questions] of this.#kept) {
			for (const [question, kept] of questions) {
				const isIt =
					kept.bot === bot &&
					kept.chat === chat &&
					messagesOf(kept).includes(message);
				if (isIt) {
					return { project, question };
				}
			}
		}
		return undefined;
	}

	// After a call that Telegram answered or refused: the file is written.
	keep({ project, question }: ProjectQuestion, kept: KeptQuestion): void {
		const questions = this.#kept.get(project) ?? new Map();
		questions.set(question, kept);
		this.#kept.set(project, questions);
		this.#writing.write(() => this.#file.write(this.#kept));
	}
}

function messagesOf(kept: KeptQuestion): readonly number[] {
	return "message" in kept
		? [...kept.olderMessages, kept.message]
		: kept.olderMessages;
}
