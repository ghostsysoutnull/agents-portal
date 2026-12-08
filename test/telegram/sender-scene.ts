import type { TestContext } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import type { RestApi } from "../../src/pages/pages.ts";
import type { ConnectionFile } from "../../src/telegram/connection-file.ts";
import { KeptQuestions } from "../../src/telegram/kept-questions.ts";
import { KeptSends } from "../../src/telegram/kept-sends.ts";
import type { QuestionFile } from "../../src/telegram/question-file.ts";
import type { ReadPointFile } from "../../src/telegram/read-point-file.ts";
import type { SentFile } from "../../src/telegram/sent-file.ts";
import type { ChatOfBot } from "../../src/telegram/telegram-chat.ts";
import { TelegramSender } from "../../src/telegram/telegram-sender.ts";
import type { Answer, Portal } from "../api/portal.ts";
import {
	answered,
	type StandInTelegram,
	type TelegramAnswering,
	type TelegramCall,
	type TelegramReply,
} from "./stand-in-telegram.ts";
import { TelegramPortal } from "./telegram-portal.ts";

// What the stand-in answers, as a test says between passes: getUpdates as the
// reading is given, then the replies given for each call in turn, then the
// reply given for the call's method, then the one given for every call, and
// else that it was sent, with a message_id that differs for each call: 1, 2,
// 3 and so on.
class ScriptedReplies {
	#reading: TelegramAnswering | undefined;
	#inTurn: TelegramReply[] = [];
	#ofMethod = new Map<string, TelegramReply>();
	#toEveryCall: TelegramReply | undefined;
	#messagesSent = 0;

	answer(call: TelegramCall): TelegramReply | Promise<TelegramReply> {
		if (call.method === "getUpdates" && this.#reading !== undefined) {
			return this.#reading(call);
		}
		return (
			this.#inTurn.shift() ??
			this.#ofMethod.get(call.method) ??
			this.#toEveryCall ??
			this.#sent()
		);
	}

	// Stays when the other replies are set back to sent.
	toReading(reading: TelegramAnswering): void {
		this.#reading = reading;
	}

	toEveryCall(reply: TelegramReply): void {
		this.#toEveryCall = reply;
	}

	toMethod(method: string, reply: TelegramReply): void {
		this.#ofMethod.set(method, reply);
	}

	inTurn(replies: readonly TelegramReply[]): void {
		this.#inTurn = [...replies];
	}

	asSent(): void {
		this.#inTurn = [];
		this.#ofMethod.clear();
		this.#toEveryCall = undefined;
	}

	#sent(): TelegramReply {
		this.#messagesSent += 1;
		return answered({ message_id: this.#messagesSent });
	}
}

// A question as a session asks it: its text, and its options when it has
// them.
export type Asking = {
	readonly session?: number;
	readonly text: string;
	readonly options?: readonly string[];
};

// A connected portal of TelegramPortal, with the projects AP and XY and the
// session 1 of AP at noon, a stand-in for Telegram that answers as the test
// says, and a sender over the portal's REST API and the file of what was
// sent, in the folder of the test.
export class SenderScene {
	readonly portal: Portal;
	readonly telegram: StandInTelegram;
	readonly #telegramPortal: TelegramPortal;
	readonly #replies: ScriptedReplies;
	#keptQuestions: KeptQuestions;
	#sender: TelegramSender;

	private constructor(
		telegramPortal: TelegramPortal,
		replies: ScriptedReplies,
	) {
		this.#telegramPortal = telegramPortal;
		this.#replies = replies;
		this.portal = telegramPortal.portal;
		this.telegram = telegramPortal.telegram;
		this.#keptQuestions = this.#newKeptQuestions();
		this.#sender = this.#newSender(this.portal.restApi());
	}

	static async start(context: TestContext): Promise<SenderScene> {
		const replies = new ScriptedReplies();
		const telegramPortal = await TelegramPortal.start(context, (call) =>
			replies.answer(call),
		);
		telegramPortal.connect();
		return new SenderScene(telegramPortal, replies);
	}

	// From now on the stand-in answers every call so.
	replyWith(reply: TelegramReply): void {
		this.#replies.toEveryCall(reply);
	}

	// From now on the stand-in answers every getUpdates so, whatever else it
	// is told.
	readWith(reading: TelegramAnswering): void {
		this.#replies.toReading(reading);
	}

	// From now on the stand-in answers every call of the method so.
	replyToMethodWith(method: string, reply: TelegramReply): void {
		this.#replies.toMethod(method, reply);
	}

	// The next calls are answered so, one reply for each call in turn.
	replyInTurnWith(replies: readonly TelegramReply[]): void {
		this.#replies.inTurn(replies);
	}

	replyAsSent(): void {
		this.#replies.asSent();
	}

	sentFile(): SentFile {
		return this.#telegramPortal.sentFile();
	}

	questionFile(): QuestionFile {
		return this.#telegramPortal.questionFile();
	}

	// Session 1 of AP asks, or the session given of the project given.
	async ask(
		{ session = 1, ...asked }: Asking,
		project = "AP",
	): Promise<Answer> {
		return this.portal.post(`/projects/${project}/questions`, {
			session,
			...asked,
		});
	}

	// The answer typed at the terminal, given by session 1 of AP, which
	// asked.
	async answerAtTerminal(question: number): Promise<Answer> {
		return this.portal.post(`/projects/AP/questions/${question}/answer`, {
			session: 1,
			answer: "B",
		});
	}

	answerOnTelegram(question: number, answer: string): void {
		this.#telegramPortal.answerOnTelegram({ project: "AP", question, answer });
	}

	disconnect(): void {
		this.#telegramPortal.disconnect();
	}

	connect(connection?: Partial<ChatOfBot>): void {
		this.#telegramPortal.connect(connection);
	}

	writeUnreadableConnection(): void {
		this.#telegramPortal.writeUnreadableFile();
	}

	// The switch's own message is forgotten, so that a test sees only what the
	// sender sends.
	async turnOn(project = "AP"): Promise<void> {
		await this.portal.post(`/projects/${project}/telegram`, { on: true });
		this.forgetCalls();
	}

	async turnOff(project = "AP"): Promise<void> {
		await this.portal.post(`/projects/${project}/telegram`, { on: false });
		this.forgetCalls();
	}

	async pass(): Promise<void> {
		await this.#sender.pass();
	}

	// As after a restart: what is kept is read from the file anew. A test may
	// hand the sender an API of its own, such as one that fails. The times
	// since when Telegram is not reached stay the portal's.
	makeSenderAnew(api = this.portal.restApi()): void {
		this.#keptQuestions = this.#newKeptQuestions();
		this.#sender = this.#newSender(api);
	}

	// What the sender keeps of the questions, which a reader shares.
	keptQuestions(): KeptQuestions {
		return this.#keptQuestions;
	}

	// A second record over the portal's database, with its clock.
	record(): PortalRecord {
		return this.#telegramPortal.record();
	}

	readPointFile(): ReadPointFile {
		return this.#telegramPortal.readPointFile();
	}

	connectionFile(): ConnectionFile {
		return this.#telegramPortal.connectionFile();
	}

	// The messages sent since the calls were last forgotten, oldest first,
	// without their entities, which the tests of the styles read.
	messages(): readonly TelegramCall["body"][] {
		return this.messagesWithEntities().map(
			({ entities: _entities, ...message }) => message,
		);
	}

	messagesWithEntities(): readonly TelegramCall["body"][] {
		return this.telegram.callsOf("sendMessage").map(({ body }) => body);
	}

	sentTexts(): readonly string[] {
		return this.messages().map(({ text }) => text);
	}

	// The changes of messages, apart from the messages sent, oldest first.
	edits(): readonly TelegramCall["body"][] {
		return this.editsWithEntities().map(
			({ entities: _entities, ...edit }) => edit,
		);
	}

	editsWithEntities(): readonly TelegramCall["body"][] {
		return this.telegram.callsOf("editMessageText").map(({ body }) => body);
	}

	// The methods of the calls, in the order they were made.
	methods(): readonly string[] {
		return this.telegram.calls.map(({ method }) => method);
	}

	forgetCalls(): void {
		this.telegram.calls.length = 0;
	}

	// The lines the portal logged, without their clock time.
	loggedLines(): readonly string[] {
		return this.portal.loggedLines().map((line) => line.replace(/^\S+ /, ""));
	}

	#newKeptQuestions(): KeptQuestions {
		return new KeptQuestions(this.questionFile(), this.portal.logger());
	}

	#newSender(api: RestApi): TelegramSender {
		const logger = this.portal.logger();
		return new TelegramSender({
			api,
			telegram: {
				connectionFile: this.connectionFile(),
				apiUrl: this.telegram.url(),
			},
			kept: new KeptSends(this.sentFile(), logger),
			keptQuestions: this.#keptQuestions,
			notReached: this.portal.notReached(),
			logger,
		});
	}
}
