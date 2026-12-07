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
	SettledQuestion,
} from "./question-answer.ts";
import type { KeptQuestion } from "./question-file.ts";
import { lastLineOf } from "./question-last-line.ts";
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

// A message sent and not changed yet.
type KeptUnchanged = Extract<KeptQuestion, { readonly message: number }>;

// One pass of a project's questions, in the order of their numbers: an open
// question is sent while the switch is on, and the message of one that is no
// longer open is changed to say so. The first call that does not reach
// Telegram ends the pass, so that the next pass tries again.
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

	// Undefined for a question that gets no call: open and sent or refused
	// already, open while the switch is off, not open and never sent to this
	// chat through this bot, or changed already.
	async #take(
		question: QuestionAnswer,
	): Promise<CallEnding<unknown> | undefined> {
		const kept = this.#kept.findInChat(
			this.#placeOf(question),
			this.#chat.chatOfBot(),
		);
		if (question.state === "open") {
			return kept === undefined && this.#isOn
				? this.#send(question)
				: undefined;
		}
		return kept !== undefined && isUnchanged(kept)
			? this.#change(question, kept)
			: undefined;
	}

	async #send(question: AskedQuestion): Promise<CallEnding<unknown>> {
		const message = await this.#messageOf(question);
		const ending = await this.#chat.sendQuestion(message.toSend());
		this.#tries.note(this.#project, ending);
		this.#keepSent(this.#placeOf(question), ending);
		return ending;
	}

	// A refusal is kept, and the question is not sent again. So is an answer
	// with no message id, for there is no message to change. Nothing is kept
	// of a call that did not reach Telegram.
	#keepSent(
		place: ProjectQuestion,
		ending: CallEnding<number | undefined>,
	): void {
		const sentTo = this.#chat.chatOfBot();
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
		question: SettledQuestion,
		kept: KeptUnchanged,
	): Promise<CallEnding<unknown>> {
		const message = await this.#messageOf(question);
		const ending = await this.#chat.change(
			message.toChange({
				message: kept.message,
				lastLine: lastLineOf(this.#project, question),
			}),
		);
		this.#tries.note(this.#project, ending);
		this.#keepChanged(this.#placeOf(question), kept, ending);
		return ending;
	}

	// A refused change is not tried again. The message stays kept, for a
	// reply to it to be matched to its question.
	#keepChanged(
		place: ProjectQuestion,
		kept: KeptUnchanged,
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

function isUnchanged(kept: KeptQuestion): kept is KeptUnchanged {
	return "message" in kept && !kept.changed;
}
