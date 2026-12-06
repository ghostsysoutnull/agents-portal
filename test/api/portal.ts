import { DatabaseSync } from "node:sqlite";
import type { Hono } from "hono";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import type { TelegramSetup } from "../../src/telegram/telegram-setup.ts";

export const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

const ORIGIN = "http://127.0.0.1:4270";

// A page the portal answered, read as text.
export type Page = {
	readonly status: number;
	readonly contentType: string;
	readonly text: string;
};

export type Answer = {
	readonly status: number;
	// The JSON the portal answered with, read loosely as a test reads it.
	// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it asked for.
	readonly body: any;
};

// The portal with its own database in memory, called directly without a port,
// and a clock that stands still until a test moves it.
export class Portal {
	readonly #app: Hono<PortalEnv>;
	readonly #loggedLines: string[] = [];
	#now = noon;

	// A test may hold the database, to break it, and may hand the portal a
	// connection to Telegram.
	constructor(
		database = new DatabaseSync(":memory:"),
		telegram?: TelegramSetup,
	) {
		const clock = { now: () => this.#now };
		this.#app = assembleApp({
			record: assembleRecord(database, clock),
			allowedHosts: ["127.0.0.1:4270", "localhost:4270"],
			clock,
			timeZone: "UTC",
			output: { print: (line) => this.#loggedLines.push(line) },
			telegram,
		});
	}

	// The lines the portal has logged so far, oldest first.
	loggedLines(): readonly string[] {
		return [...this.#loggedLines];
	}

	// Forgets the lines logged so far, such as those of a test's setup.
	forgetLoggedLines(): void {
		this.#loggedLines.length = 0;
	}

	// Moves the clock to so many minutes after noon.
	atMinute(minutes: number): void {
		this.#now = noon.add({ minutes });
	}

	async get(path: string): Promise<Answer> {
		return this.request(`${ORIGIN}/api${path}`);
	}

	async post(path: string, body: object): Promise<Answer> {
		return this.postTo(`/api${path}`, body);
	}

	// At an address with its /api, as a page's script calls it.
	async postTo(address: string, body: object): Promise<Answer> {
		return this.request(`${ORIGIN}${address}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	// As Claude Code sends its telemetry.
	async postLogs(body: object): Promise<Answer> {
		return this.request(`${ORIGIN}/v1/logs`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	// A page, at its address without /api.
	async getPage(path: string, origin = ORIGIN): Promise<Page> {
		const response = await this.#app.request(`${origin}${path}`);
		return {
			status: response.status,
			contentType: response.headers.get("content-type") ?? "",
			text: await response.text(),
		};
	}

	// A call of one of the portal's own MCP tools, as a session measured it.
	async measureToolCall(
		session: number,
		inputBytes: number,
		resultBytes: number,
	): Promise<void> {
		await this.post(`/projects/AP/sessions/${session}/tool-call`, {
			tool: "claim",
			inputBytes,
			resultBytes,
		});
	}

	async request(url: string, init?: RequestInit): Promise<Answer> {
		const response = await this.#app.request(url, init);
		return { status: response.status, body: await response.json() };
	}
}

// A portal with the project AP and its tasks AP-1 and AP-2, the project XY and
// its task XY-1, and the sessions 1 and 2 of AP, opened at noon.
export async function portalWithTwoSessions(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects", { key: "XY", name: "Another project" });
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/items", task("The second task"));
	await portal.post("/projects/XY/items", task("A task of XY"));
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	return portal;
}

export function task(title: string) {
	return { kind: "task", title, description: "" };
}

export function handoffSections() {
	return {
		done: "What was done.",
		left: "What is left.",
		learned: "What was learned.",
		itemsDone: [],
		itemsLeft: [],
	};
}

// The kinds of the events in a project's log, oldest first.
export async function eventKinds(
	portal: Portal,
	project: string,
): Promise<string[]> {
	const { body } = await portal.get(`/projects/${project}/events`);
	return body.events.map((event: { kind: string }) => event.kind);
}
