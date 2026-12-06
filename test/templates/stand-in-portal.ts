import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { mcpUrl } from "./served-portal.ts";

// A call the stand-in was made, with its body read as JSON.
export type Call = {
	readonly method: string;
	readonly path: string;
	// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it sent.
	readonly body: any;
};

// What the stand-in answers to a call: "never" leaves it hanging, and
// "trickle" begins an answer and sends one byte of it each second.
export type Reply =
	| { readonly status: number; readonly body: object }
	| "never"
	| "trickle";

const TRICKLE_MS = 1000;
const TRICKLE_LENGTH = 1000;

const REPOSITORY_WITH_NOTHING = { branches: [], notPushed: [] };

// Answers as a test tells it, for the answers a real portal never gives.
// By default it has no branch, and takes every state.
export class StandInPortal {
	readonly calls: Call[] = [];
	readonly #server: Server;
	readonly #answer: (call: Call) => Reply;
	readonly #replyDelayMs: number;

	private constructor(answer: (call: Call) => Reply, replyDelayMs: number) {
		this.#answer = answer;
		this.#replyDelayMs = replyDelayMs;
		this.#server = createServer((request, response) => {
			this.#take(request, response);
		});
	}

	static async start(
		answer: (call: Call) => Reply = takeEveryState,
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
			body: text === "" ? undefined : JSON.parse(text),
		};
		this.calls.push(call);
		const reply = this.#answer(call);
		if (reply === "trickle") {
			trickle(response);
			return;
		}
		if (reply === "never") {
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, this.#replyDelayMs));
		response.writeHead(reply.status, { "content-type": "application/json" });
		response.end(JSON.stringify(reply.body));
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
		"content-length": String(TRICKLE_LENGTH),
	});
	const byteEachSecond = setInterval(() => response.write(" "), TRICKLE_MS);
	response.on("close", () => clearInterval(byteEachSecond));
}
