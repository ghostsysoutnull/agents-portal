import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

// A call the stand-in was made: the key and the method from its address, and
// its body read as JSON.
export type TelegramCall = {
	readonly token: string;
	readonly method: string;
	// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it sent.
	readonly body: any;
};

// "never" leaves the call hanging, and "not json" answers with plain text.
// "held after status" sends the status and holds the rest, and "closed
// halfway" sends half of an answer and closes the connection.
export type TelegramReply =
	| { readonly status: number; readonly body: object }
	| { readonly status: number; readonly text: string }
	| "never"
	| "not json"
	| "held after status"
	| "closed halfway";

export type TelegramAnswering = (
	call: TelegramCall,
) => TelegramReply | Promise<TelegramReply>;

// Answers the calls of the bot as a test tells it, on 127.0.0.1 and a port
// of its own.
export class StandInTelegram {
	readonly calls: TelegramCall[] = [];
	readonly #server: Server;
	readonly #answer: TelegramAnswering;

	private constructor(answer: TelegramAnswering) {
		this.#answer = answer;
		this.#server = createServer((request, response) => {
			this.#take(request, response);
		});
	}

	static async start(answer: TelegramAnswering): Promise<StandInTelegram> {
		const standIn = new StandInTelegram(answer);
		await new Promise<void>((resolve) =>
			standIn.#server.listen(0, "127.0.0.1", resolve),
		);
		return standIn;
	}

	url(): string {
		return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
	}

	callsOf(method: string): TelegramCall[] {
		return this.calls.filter((call) => call.method === method);
	}

	async stop(): Promise<void> {
		this.#server.closeAllConnections();
		await new Promise((resolve) => this.#server.close(resolve));
	}

	async #take(request: IncomingMessage, response: ServerResponse) {
		let text = "";
		for await (const chunk of request) {
			text += chunk;
		}
		const [, bot, method] = (request.url ?? "").split("/");
		const call = {
			token: (bot ?? "").replace(/^bot/, ""),
			method: method ?? "",
			body: text === "" ? undefined : JSON.parse(text),
		};
		this.calls.push(call);
		reply(await this.#answer(call), response);
	}
}

const NOT_JSON = { status: 200, text: "Bad Gateway" } as const;

const HALF_AN_ANSWER = '{"ok":true,"res';

function reply(answer: TelegramReply, response: ServerResponse): void {
	if (answer === "never") {
		return;
	}
	if (answer === "not json") {
		replyWithText(NOT_JSON, response);
	} else if (answer === "held after status") {
		response.writeHead(200, { "content-type": "application/json" });
		response.flushHeaders();
	} else if (answer === "closed halfway") {
		closeHalfway(response);
	} else if ("text" in answer) {
		replyWithText(answer, response);
	} else {
		response.writeHead(answer.status, { "content-type": "application/json" });
		response.end(JSON.stringify(answer.body));
	}
}

function replyWithText(
	{ status, text }: { readonly status: number; readonly text: string },
	response: ServerResponse,
): void {
	response.writeHead(status, { "content-type": "text/plain" });
	response.end(text);
}

// The length promised is twice what is sent, so the answer is cut short.
function closeHalfway(response: ServerResponse): void {
	response.writeHead(200, {
		"content-type": "application/json",
		"content-length": 2 * HALF_AN_ANSWER.length,
	});
	response.write(HALF_AN_ANSWER, () => response.socket?.destroy());
}

// The reply, once the milliseconds have gone by.
export async function later(
	milliseconds: number,
	reply: TelegramReply,
): Promise<TelegramReply> {
	await new Promise((resolve) => setTimeout(resolve, milliseconds));
	return reply;
}

export function answered(result: unknown): TelegramReply {
	return { status: 200, body: { ok: true, result } };
}

export function refused(errorCode: number, description: string): TelegramReply {
	return {
		status: errorCode,
		body: { ok: false, error_code: errorCode, description },
	};
}

// An address where nothing listens: a port that was just let go.
export async function addressWithNothing(): Promise<string> {
	const standIn = await StandInTelegram.start(() => "never");
	const url = standIn.url();
	await standIn.stop();
	return url;
}
