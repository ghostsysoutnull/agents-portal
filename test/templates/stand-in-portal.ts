import {
	createServer,
	type IncomingHttpHeaders,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { mcpUrl } from "./served-portal.ts";

// A call the stand-in was made, with its body read as JSON, and when it came
// in milliseconds of performance.now().
export type Call = {
	readonly method: string;
	readonly path: string;
	readonly headers: IncomingHttpHeaders;
	readonly at: number;
	// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it sent.
	readonly body: any;
};

// What the stand-in answers to a call: a body in JSON, a text that is not
// JSON, with an address to go to instead when there is one, or one of these. "never" leaves it hanging,
// "trickle" begins an answer and sends one byte of it each second, "break"
// closes the connection with no answer, and "break-midway" begins an answer
// of 500 and closes the connection after the first part of its text.
export type Reply =
	| { readonly status: number; readonly body: object }
	| {
			readonly status: number;
			readonly text: string;
			readonly location?: string;
	  }
	| "never"
	| "trickle"
	| "break"
	| "break-midway";

// How the stand-in answers a call: at once, or once the test lets it go.
export type Answering = (call: Call) => Reply | Promise<Reply>;

const TRICKLE_MS = 1000;
const ANNOUNCED_LENGTH = 1000;
const FIRST_PART = '{"refusal": "The first part';

const REPOSITORY_WITH_NOTHING = { branches: [], notPushed: [] };

// Answers as a test tells it, for the answers a real portal never gives.
// By default it has no branch, and takes every state.
export class StandInPortal {
	readonly calls: Call[] = [];
	readonly #server: Server;
	readonly #answer: Answering;
	readonly #replyDelayMs: number;

	private constructor(answer: Answering, replyDelayMs: number) {
		this.#answer = answer;
		this.#replyDelayMs = replyDelayMs;
		this.#server = createServer((request, response) => {
			this.#take(request, response);
		});
	}

	static async start(
		answer: Answering = takeEveryState,
		replyDelayMs = 0,
	): Promise<StandInPortal> {
		const standIn = new StandInPortal(answer, replyDelayMs);
		await new Promise<void>((resolve) =>
			standIn.#server.listen(0, "127.0.0.1", resolve),
		);
		return standIn;
	}

	mcpUrl(): string {
		return mcpUrl((this.#server.address() as AddressInfo).port, "AP");
	}

	// The states it was sent, oldest first.
	statesPosted(): Call[] {
		return this.calls.filter((call) => call.method === "POST");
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
		const call = {
			method: request.method ?? "",
			path: request.url ?? "",
			headers: request.headers,
			at: performance.now(),
			body: text === "" ? undefined : JSON.parse(text),
		};
		this.calls.push(call);
		await this.#reply(await this.#answer(call), response);
	}

	async #reply(reply: Reply, response: ServerResponse): Promise<void> {
		if (reply === "trickle") {
			trickle(response);
		} else if (reply === "break") {
			response.socket?.destroy();
		} else if (reply === "break-midway") {
			breakMidway(response);
		} else if (reply !== "never") {
			await new Promise((resolve) => setTimeout(resolve, this.#replyDelayMs));
			answerWhole(reply, response);
		}
	}
}

function answerWhole(
	reply: Exclude<Reply, string>,
	response: ServerResponse,
): void {
	if ("body" in reply) {
		response.writeHead(reply.status, { "content-type": "application/json" });
		response.end(JSON.stringify(reply.body));
	} else {
		const location =
			reply.location === undefined ? {} : { location: reply.location };
		response.writeHead(reply.status, {
			"content-type": "text/plain",
			...location,
		});
		response.end(reply.text);
	}
}

export function takeEveryState(call: Call): Reply {
	return { status: 200, body: answerTo(call) };
}

// What a portal with no branch answers to the repository's addresses.
export function answerTo(call: Call): object {
	return call.path.endsWith("/commits")
		? { commits: [] }
		: REPOSITORY_WITH_NOTHING;
}

function trickle(response: ServerResponse): void {
	response.writeHead(200, {
		"content-type": "application/json",
		"content-length": String(ANNOUNCED_LENGTH),
	});
	const byteEachSecond = setInterval(() => response.write(" "), TRICKLE_MS);
	response.on("close", () => clearInterval(byteEachSecond));
}

function breakMidway(response: ServerResponse): void {
	response.writeHead(500, {
		"content-type": "application/json",
		"content-length": String(ANNOUNCED_LENGTH),
	});
	response.write(FIRST_PART, () => response.socket?.destroy());
}
