import { z } from "zod";

export type Refusal = {
	readonly kind: "refused";
	readonly errorCode: number;
	readonly description: string;
};

// How a call to Telegram ended. "Not reached" carries no text of what was
// thrown: the address of a call holds the key.
export type CallEnding<Result> =
	| { readonly kind: "answered"; readonly result: Result }
	| Refusal
	| { readonly kind: "not reached" };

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

const NOT_REACHED = { kind: "not reached" } as const;

// The three calls to Telegram the portal makes, as one bot.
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

	async #call<Result>(call: Call<Result>): Promise<CallEnding<Result>> {
		try {
			return endingOf(await this.#post(call), call.result);
		} catch {
			return NOT_REACHED;
		}
	}

	async #post<Result>({ method, body, heldFor }: Call<Result>) {
		const { apiUrl, token, replyWait } = this.#setup;
		const inTime = replyWait.add(heldFor ?? new Temporal.Duration());
		const response = await fetch(`${apiUrl}/bot${token}/${method}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(inTime.total("milliseconds")),
		});
		return (await response.json()) as unknown;
	}
}

type Call<Result> = {
	readonly method: string;
	readonly body: object;
	readonly result: z.ZodType<Result>;
	readonly heldFor?: Temporal.Duration;
};

function endingOf<Result>(
	answer: unknown,
	result: z.ZodType<Result>,
): CallEnding<Result> {
	const answered = z.object({ ok: z.literal(true), result }).safeParse(answer);
	if (answered.success) {
		return { kind: "answered", result: answered.data.result };
	}
	const refused = Refused.safeParse(answer);
	if (refused.success) {
		const { error_code, description } = refused.data;
		return { kind: "refused", errorCode: error_code, description };
	}
	return NOT_REACHED;
}
