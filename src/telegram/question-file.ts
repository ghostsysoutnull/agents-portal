import { z } from "zod";
import {
	findJsonAt,
	pathBesideRecord,
	writeThroughNewFile,
} from "./file-beside-record.ts";
import type { ChatOfBot } from "./telegram-chat.ts";

const ENDING = ".telegram-questions.json";

// What is kept of a question sent to a chat through a bot: the message
// Telegram made of it, and whether that message was changed; or that Telegram
// refused it. A question sent again after a turn off and a turn on keeps its
// older messages, oldest first, so that a reply to any of them finds it.
export type KeptQuestion = ChatOfBot & {
	readonly olderMessages: readonly number[];
} & (
		| { readonly message: number; readonly changed: boolean }
		| { readonly refused: true }
	);

// What is kept of each question of a project, by its number.
export type KeptProjectQuestions = ReadonlyMap<number, KeptQuestion>;

// What is kept, by the project's key.
export type KeptQuestionsOfProjects = ReadonlyMap<string, KeptProjectQuestions>;

// Telegram numbers a bot's messages from 1.
const MESSAGE = z.number().int().min(1);

// A group's chat is below 0. A file written before the older messages were
// kept has none.
const SENT_TO = {
	bot: z.string(),
	chat: z.number().int(),
	olderMessages: z.array(MESSAGE).optional(),
};

const EntryInput = z.union([
	z.object({ ...SENT_TO, message: MESSAGE, changed: z.boolean().optional() }),
	z.object({ ...SENT_TO, refused: z.literal(true) }),
]);

const QUESTION_NUMBER = /^[1-9][0-9]*$/;

const FileInput = z.record(
	z.string(),
	z.record(z.string().regex(QUESTION_NUMBER), EntryInput),
);

type FileEntry = z.infer<typeof EntryInput>;

// The file that keeps what was sent to Telegram of the questions, beside the
// record's file, so that a restart sends no question twice.
export class QuestionFile {
	readonly #path: string;

	constructor(path: string) {
		this.#path = path;
	}

	static besideRecord(databaseFile: string): QuestionFile {
		return new QuestionFile(pathBesideRecord(databaseFile, ENDING));
	}

	path(): string {
		return this.#path;
	}

	// A file that is not there, or that cannot be read as what is kept, keeps
	// nothing.
	read(): KeptQuestionsOfProjects {
		const parsed = FileInput.safeParse(findJsonAt(this.#path));
		return parsed.success ? keptOf(parsed.data) : new Map();
	}

	// Throws what failed, and leaves the file as it was.
	write(kept: KeptQuestionsOfProjects): void {
		writeThroughNewFile(this.#path, textOf(kept));
	}
}

function keptOf(fileInput: z.infer<typeof FileInput>): KeptQuestionsOfProjects {
	return new Map(
		Object.entries(fileInput).map(([project, questions]) => [
			project,
			new Map(
				Object.entries(questions).map(([number, entry]) => [
					Number(number),
					keptQuestionOf(entry),
				]),
			),
		]),
	);
}

function keptQuestionOf(entry: FileEntry): KeptQuestion {
	const olderMessages = entry.olderMessages ?? [];
	return "refused" in entry
		? { ...entry, olderMessages }
		: { ...entry, olderMessages, changed: entry.changed ?? false };
}

function textOf(kept: KeptQuestionsOfProjects): string {
	const json = Object.fromEntries(
		[...kept].map(([project, questions]) => [
			project,
			Object.fromEntries(
				[...questions].map(([number, question]) => [
					String(number),
					entryOf(question),
				]),
			),
		]),
	);
	return `${JSON.stringify(json, null, "\t")}\n`;
}

// "changed" is written only once it is true, and the older messages only
// when there are any, so that a file reads as it did before them.
function entryOf(question: KeptQuestion): FileEntry {
	const { bot, chat, olderMessages } = question;
	const sentTo =
		olderMessages.length === 0
			? { bot, chat }
			: { bot, chat, olderMessages: [...olderMessages] };
	if ("refused" in question) {
		return { ...sentTo, refused: true };
	}
	const { message, changed } = question;
	return changed ? { ...sentTo, message, changed } : { ...sentTo, message };
}
