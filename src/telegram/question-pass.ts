import type { ItemAnswer } from "../pages/item-answer.ts";
import type { RestApi } from "../pages/pages.ts";
import { itemPath, projectPath } from "../pages/project-paths.ts";
import type { ProjectQuestion } from "./call-failure-lines.ts";
import type { KeptQuestions } from "./kept-questions.ts";
import { findFinalRefusal, isReached } from "./not-reached-times.ts";
import type {
	AskedQuestion,
	QuestionAnswer,
	QuestionsAnswer,
} from "./question-answer.ts";
import type { KeptQuestion } from "./question-file.ts";
import { lastLineOf, turnedOffLine } from "./question-last-line.ts";
import { QuestionMessage } from "./question-message.ts";
import { readAnswer } from "./rest-answer.ts";
import type { SendingLog } from "./sending-log.ts";
import type { CallEnding } from "./telegram-api.ts";
import type { TelegramChat } from "./telegram-chat.ts";
import type { TelegramTries } from "./telegram-tries.ts";

// What every pass of a project's questions goes by.
export type QuestionPassTools = {
	readonly api: RestApi;
	readonly kept: KeptQuestions;
	readonly tries: TelegramTries;
	readonly log: SendingLog;
};

export type QuestionPassSetup = QuestionPassTools & {
	readonly project: string;
	readonly chat: TelegramChat;
	readonly isOn: boolean;
};

// A message kept of a question, changed or not.
type KeptMessage = Extract<KeptQuestion, { readonly message: number }>;

// A call to send a question, and the older messages it keeps beside the
// new one.
type Sending = {
	readonly ending: CallEnding<number | undefined>;
	readonly olderMessages: readonly number[];
};

// A question that has no message kept in the chat has no older messages
// either.
const NO_OLDER_MESSAGES: readonly number[] = [];

// One pass of a project's questions, in the order of their numbers. While
// the switch is on an open question has a message with its buttons; while it
// is off its message loses them; and the message of a question that is no
// longer open is changed to say what became of it. The first call that does
// not reach Telegram ends the pass, so that the next pass tries again.
export class QuestionPass {
	readonly #project: string;
	readonly #chat: TelegramChat;
	readonly #isOn: boolean;
	readonly #api: RestApi;
	readonly #kept: KeptQuestions;
	readonly #tries: TelegramTries;
	readonly #log: SendingLog;

	constructor(setup: QuestionPassSetup) {
		this.#project = setup.project;
		this.#chat = setup.chat;
		this.#isOn = setup.isOn;
		this.#api = setup.api;
		this.#kept = setup.kept;
		this.#tries = setup.tries;
		this.#log = setup.log;
	}

	async run(): Promise<void> {
		const { questions } = await readAnswer<QuestionsAnswer>(
			this.#api,
			`${projectPath(this.#project)}/questions`,
		);
		for (const question of questions) {
			const ending = await this.#take(question);
			if (ending !== undefined && !isReached(ending)) {
				return;
			}
		}
	}

	// Undefined for a question that gets no call. A message changed once is
	// not changed again.
	async #take(
		question: QuestionAnswer,
	): Promise<CallEnding<unknown> | undefined> {
		const kept = this.#kept.findInChat(
			this.#placeOf(question),
			this.#chat.chatOfBot(),
		);
		if (question.state === "open") {
			return this.#isOn
				? this.#takeOpenWhileOn(question, kept)
				: this.#takeOpenWhileOff(question, kept);
		}
		return kept !== undefined && isUnchanged(kept)
			? this.#change(question, kept, lastLineOf(question))
			: undefined;
	}

	// Sent when nothing is kept, and sent again when its message was changed
	// at a turn off. Not sent again once Telegram refused it.
	async #takeOpenWhileOn(
		question: AskedQuestion,
		kept: KeptQuestion | undefined,
	): Promise<CallEnding<unknown> | undefined> {
		if (kept === undefined) {
			return this.#send(question, NO_OLDER_MESSAGES);
		}
		return isMessage(kept) && kept.changed
			? this.#send(question, [...kept.olderMessages, kept.message])
			: undefined;
	}

	async #takeOpenWhileOff(
		question: AskedQuestion,
		kept: KeptQuestion | undefined,
	): Promise<CallEnding<unknown> | undefined> {
		return kept !== undefined && isUnchanged(kept)
			? this.#change(question, kept, turnedOffLine(this.#project))
			: undefined;
	}

	async #send(
		question: AskedQuestion,
		olderMessages: readonly number[],
	): Promise<CallEnding<unknown>> {
		const message = await this.#messageOf(question);
		const ending = await this.#chat.sendQuestion(message.toSend());
		this.#tries.note(this.#project, ending);
		this.#keepSent(this.#placeOf(question), { ending, olderMessages });
		return ending;
	}

	// A refusal is kept, and the question is not sent again. So is an answer
	// with no message id, for there is no message to change. Nothing is kept
	// of a call that did not reach Telegram.
	#keepSent(place: ProjectQuestion, { ending, olderMessages }: Sending): void {
		const sentTo = { ...this.#chat.chatOfBot(), olderMessages };
		const refusal = findFinalRefusal(ending);
		if (ending.kind === "answered") {
			const message = ending.result;
			this.#kept.keep(
				place,
				message === undefined
					? { ...sentTo, refused: true }
					: { ...sentTo, message, changed: false },
			);
		} else if (refusal !== undefined) {
			this.#log.questionRefused(place, refusal);
			this.#kept.keep(place, { ...sentTo, refused: true });
		}
	}

	async #change(
		question: AskedQuestion,
		kept: KeptMessage,
		lastLine: string,
	): Promise<CallEnding<unknown>> {
		const message = await this.#messageOf(question);
		const ending = await this.#chat.change(
			message.toChange({ message: kept.message, lastLine }),
		);
		this.#tries.note(this.#project, ending);
		this.#keepChanged(this.#placeOf(question), kept, ending);
		return ending;
	}

	// A refused change is not tried again. The message stays kept, for a
	// reply to it to be matched to its question.
	#keepChanged(
		place: ProjectQuestion,
		kept: KeptMessage,
		ending: CallEnding<unknown>,
	): void {
		const refusal = findFinalRefusal(ending);
		if (refusal !== undefined) {
			this.#log.changeRefused(place, refusal);
		}
		if (isReached(ending)) {
			this.#kept.keep(place, { ...kept, changed: true });
		}
	}

	// The work item's title is read at each call, as it is now, archived or
	// not.
	async #messageOf(question: AskedQuestion): Promise<QuestionMessage> {
		const project = this.#project;
		if (question.item === undefined) {
			return new QuestionMessage({ project, question });
		}
		const { item: workItem } = await readAnswer<ItemAnswer>(
			this.#api,
			itemPath(project, question.item),
		);
		const item = { id: question.item, title: workItem.title };
		return new QuestionMessage({ project, question, item });
	}

	#placeOf({ number }: AskedQuestion): ProjectQuestion {
		return { project: this.#project, question: number };
	}
}

function isMessage(kept: KeptQuestion): kept is KeptMessage {
	return "message" in kept;
}

function isUnchanged(kept: KeptQuestion): kept is KeptMessage {
	return isMessage(kept) && !kept.changed;
}
