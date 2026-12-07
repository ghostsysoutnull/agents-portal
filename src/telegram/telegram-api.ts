import { z } from "zod";
import { reasonOf, unreadableAnswer } from "./not-reached-reason.ts";

export type Refusal = {
	readonly kind: "refused";
	readonly errorCode: number;
	readonly description: string;
};

// A call that did not reach Telegram: why, in fixed words, and how long it
// took, in whole milliseconds by the machine's steady clock.
export type NotReached = {
	readonly kind: "not reached";
	readonly reason: string;
	readonly elapsedMilliseconds: number;
};

type Answered<Result> = { readonly kind: "answered"; readonly result: Result };

// How a call to Telegram ended.
export type CallEnding<Result> = Answered<Result> | Refusal | NotReached;

// How a call ended, before the time it took is added to "not reached".
type Outcome<Result> =
	| Answered<Result>
	| Refusal
	| { readonly kind: "not reached"; readonly reason: string };

const Bot = z.object({ username: z.string() });

const Update = z.object({
	update_id: z.number().int(),
	message: z
		.object({
			chat: z.object({ id: z.number().int(), type: z.string() }),
			from: z
				.object({
					is_bot: z.boolean(),
					first_name: z.string(),
					last_name: z.string().optional(),
					username: z.string().optional(),
				})
				.optional(),
		})
		.optional(),
});

export type Bot = z.infer<typeof Bot>;
export type Update = z.infer<typeof Update>;
export type Sender = NonNullable<NonNullable<Update["message"]>["from"]>;

// A button below a message, and what a tap on it sends back to the portal.
export type InlineButton = {
	readonly text: string;
	readonly callback_data: string;
};

// The buttons below a message, in rows. An empty list takes them away.
export type InlineKeyboard = {
	readonly inline_keyboard: readonly (readonly InlineButton[])[];
};

// The text of a message, sent as it is, and its buttons when it has them.
export type MessageBody = {
	readonly text: string;
	readonly reply_markup?: InlineKeyboard;
};

// A message sent before, by its id, and what it becomes.
export type MessageChange = MessageBody & { readonly message_id: number };

// Telegram numbers a bot's messages from 1.
const SentMessage = z.object({ message_id: z.number().int().min(1) });

export type UpdatesRequest = {
	readonly offset?: number;
	// In whole seconds: how long Telegram holds the call open for an update.
	readonly timeout: number;
	readonly allowed_updates?: readonly string[];
};

// How long the portal waits for Telegram to answer a call, beyond what the
// call asked Telegram to wait.
export const TELEGRAM_REPLY_WAIT = Temporal.Duration.from({ seconds: 10 });

export type TelegramApiSetup = {
	readonly apiUrl: string;
	readonly token: string;
	// How long a call may take, beyond what it asked Telegram to wait.
	readonly replyWait: Temporal.Duration;
};

const Refused = z.object({
	ok: z.literal(false),
	error_code: z.number().int(),
	description: z.string(),
});

// The calls to Telegram the portal makes, as one bot.
export class TelegramApi {
	readonly #setup: TelegramApiSetup;

	constructor(setup: TelegramApiSetup) {
		this.#setup = setup;
	}

	getMe(): Promise<CallEnding<Bot>> {
		return this.#call({ method: "getMe", body: {}, result: Bot });
	}

	getUpdates(request: UpdatesRequest): Promise<CallEnding<Update[]>> {
		return this.#call({
			method: "getUpdates",
			body: request,
			result: z.array(Update),
			heldFor: Temporal.Duration.from({ seconds: request.timeout }),
		});
	}

	// The message rings on the human's phone.
	sendMessage(chatId: number, text: string): Promise<CallEnding<unknown>> {
		return this.#call({
			method: "sendMessage",
			body: { chat_id: chatId, text },
			result: z.unknown(),
		});
	}

	// The message arrives without a sound.
	sendMessageSilently(
		chatId: number,
		text: string,
	): Promise<CallEnding<unknown>> {
		return this.#call({
			method: "sendMessage",
			body: { chat_id: chatId, text, disable_notification: true },
			result: z.unknown(),
		});
	}

	// A question rings on the human's phone. The result is the message's id,
	// undefined when the answer has none.
	async sendQuestion(
		chatId: number,
		body: MessageBody,
	): Promise<CallEnding<number | undefined>> {
		const ending = await this.#call({
			method: "sendMessage",
			body: { chat_id: chatId, ...body },
			result: z.unknown(),
		});
		return ending.kind === "answered"
			? { kind: "answered", result: messageIdOf(ending.result) }
			: ending;
	}

	// The answer's result is not read. A change makes no sound.
	editMessageText(
		chatId: number,
		change: MessageChange,
	): Promise<CallEnding<unknown>> {
		return this.#call({
			method: "editMessageText",
			body: { chat_id: chatId, ...change },
			result: z.unknown(),
		});
	}

	async #call<Result>(call: Call<Result>): Promise<CallEnding<Result>> {
		const startedAt = performance.now();
		const outcome = await this.#outcomeOf(call);
		if (outcome.kind !== "not reached") {
			return outcome;
		}
		const elapsedMilliseconds = Math.ceil(performance.now() - startedAt);
		return { ...outcome, elapsedMilliseconds };
	}

	async #outcomeOf<Result>(call: Call<Result>): Promise<Outcome<Result>> {
		const limit = this.#limitOf(call);
		const posted = await attempt(() => this.#post(call, limit));
		if (!posted.done) {
			return notReached(reasonOf(posted.fault, { limit }));
		}
		const response = posted.value;
		const { status } = response;
		const read = await attempt(() => response.json() as Promise<unknown>);
		if (!read.done) {
			return notReached(reasonOf(read.fault, { limit, status }));
		}
		return outcomeOfAnswer(read.value, { result: call.result, status });
	}

	// The portal's wait, and what the call asked Telegram to hold it for.
	#limitOf({ heldFor }: Call<unknown>): Temporal.Duration {
		return this.#setup.replyWait.add(heldFor ?? new Temporal.Duration());
	}

	#post(
		{ method, body }: Call<unknown>,
		limit: Temporal.Duration,
	): Promise<Response> {
		const { apiUrl, token } = this.#setup;
		return fetch(`${apiUrl}/bot${token}/${method}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(limit.total("milliseconds")),
		});
	}
}

type Call<Result> = {
	readonly method: string;
	readonly body: object;
	readonly result: z.ZodType<Result>;
	readonly heldFor?: Temporal.Duration;
};

// What a step of a call gave, or the fault it threw.
type Attempt<Value> =
	| { readonly done: true; readonly value: Value }
	| { readonly done: false; readonly fault: unknown };

async function attempt<Value>(
	step: () => Promise<Value>,
): Promise<Attempt<Value>> {
	try {
		return { done: true, value: await step() };
	} catch (fault) {
		return { done: false, fault };
	}
}

function messageIdOf(result: unknown): number | undefined {
	const sent = SentMessage.safeParse(result);
	return sent.success ? sent.data.message_id : undefined;
}

function notReached(reason: string): Outcome<never> {
	return { kind: "not reached", reason };
}

// What an answer read as JSON is checked against: the shape of its result,
// and the status the answer came with.
type AnswerCheck<Result> = {
	readonly result: z.ZodType<Result>;
	readonly status: number;
};

function outcomeOfAnswer<Result>(
	answer: unknown,
	{ result, status }: AnswerCheck<Result>,
): Outcome<Result> {
	const answered = z.object({ ok: z.literal(true), result }).safeParse(answer);
	if (answered.success) {
		return { kind: "answered", result: answered.data.result };
	}
	const refused = Refused.safeParse(answer);
	if (refused.success) {
		const { error_code, description } = refused.data;
		return { kind: "refused", errorCode: error_code, description };
	}
	return notReached(unreadableAnswer(status));
}
