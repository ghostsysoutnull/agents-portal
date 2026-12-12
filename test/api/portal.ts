import { DatabaseSync } from "node:sqlite";
import type { Hono } from "hono";
import type { TelegramTimer } from "../../src/api/app.ts";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import type { QuestionWait } from "../../src/api/question-hold.ts";
import type { LogOutput } from "../../src/logging/log-output.ts";
import { Logger } from "../../src/logging/logger.ts";
import {
	type AppAssembly,
	assemblePortal,
	assembleRecord,
} from "../../src/main.ts";
import type { RestApi as ToolsRestApi } from "../../src/mcp/project-api.ts";
import type { RestApi } from "../../src/pages/pages.ts";
import type { Clock } from "../../src/record/clock.ts";
import type { NotReachedTimes } from "../../src/telegram/not-reached-times.ts";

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

const TIME_ZONE = "UTC";

// The lengths of time a test may give the portal in place of the real ones:
// the record's silence limit, and how long a request for a question is held.
export type PortalTiming = {
	readonly silenceLimit?: Temporal.Duration;
	readonly questionWait?: QuestionWait;
};

// What a test may hand the portal: a connection to Telegram, a worktree
// script of its own, a folder for its code, a table of lines for its
// addresses, what makes its sample portal, and lengths of time of its own.
export type PortalOptions = Pick<
	AppAssembly,
	| "telegram"
	| "worktreeScript"
	| "folder"
	| "addressLines"
	| "makeSamplePortal"
	| "sampleRunLimit"
> &
	PortalTiming;

// The portal with its own database in memory, called directly without a port,
// and a clock that stands still until a test moves it, or that moves on by a
// step each time it is read.
export class Portal {
	readonly #app: Hono<PortalEnv>;
	readonly #telegramTimer: TelegramTimer;
	readonly #notReached: NotReachedTimes;
	readonly #loggedLines: string[] = [];
	readonly #output: LogOutput = {
		print: (line) => this.#loggedLines.push(line),
	};
	readonly #clock: Clock;
	#now = noon;
	#step = new Temporal.Duration();

	// A test may hold the database, to break it.
	constructor(
		database = new DatabaseSync(":memory:"),
		{ silenceLimit, ...options }: PortalOptions = {},
	) {
		this.#clock = { now: () => this.#readClock() };
		const { app, telegramTimer, notReached } = assemblePortal({
			record: assembleRecord(database, this.#clock, silenceLimit),
			allowedHosts: ["127.0.0.1:4270", "localhost:4270"],
			clock: this.#clock,
			timeZone: TIME_ZONE,
			output: this.#output,
			...options,
		});
		this.#app = app;
		this.#telegramTimer = telegramTimer;
		this.#notReached = notReached;
	}

	// The sending to Telegram, as the portal assembles it, not started.
	telegramTimer(): TelegramTimer {
		return this.#telegramTimer;
	}

	// The portal's own place for the times since when Telegram is not reached,
	// for a sender a test builds.
	notReached(): NotReachedTimes {
		return this.#notReached;
	}

	// The clock the portal reads, for a second record over its database.
	clock(): Clock {
		return this.#clock;
	}

	// The REST API at its address, through the portal's door.
	restApi(): RestApi {
		return { request: (path) => this.#app.request(`${ORIGIN}/api${path}`) };
	}

	// The REST API at its address, through the portal's door, as the MCP
	// tools call it: with the method, the headers and the body.
	toolsRestApi(): ToolsRestApi {
		return {
			request: (path, init) => this.#app.request(`${ORIGIN}/api${path}`, init),
		};
	}

	// A logger that writes to the portal's logged lines, with its clock.
	logger(): Logger {
		return new Logger({
			output: this.#output,
			clock: this.#clock,
			timeZone: TIME_ZONE,
		});
	}

	// From now on, each reading of the clock is the step later than the one
	// before.
	moveClockOnEachReading(step: Temporal.Duration): void {
		this.#step = step;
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

	// Moves the clock to so long after noon.
	atTimeAfterNoon(sinceNoon: Temporal.DurationLike): void {
		this.#now = noon.add(sinceNoon);
	}

	#readClock(): Temporal.Instant {
		const now = this.#now;
		this.#now = now.add(this.#step);
		return now;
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

	// The portal's answer as it is, at an address without its origin.
	async respondTo(path: string, init?: RequestInit): Promise<Response> {
		return this.#app.request(`${ORIGIN}${path}`, init);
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
export async function portalWithTwoSessions(
	options: PortalOptions = {},
): Promise<Portal> {
	const portal = new Portal(undefined, options);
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

// The worktree events of a project, oldest first, each with its kind, its
// details and who did it.
export async function worktreeEventsOf(portal: Portal, project = "AP") {
	const { body } = await portal.get(`/projects/${project}/events`);
	return body.events
		.filter(({ kind }: { kind: string }) => kind.startsWith("worktree-"))
		.map(({ kind, details, actor }: Record<string, unknown>) => ({
			kind,
			details,
			actor,
		}));
}

// Has the session create, claim and finish a task of AP, and answers the
// finish.
export async function finishNewTask(
	portal: Portal,
	session = 1,
): Promise<Answer> {
	const { body } = await portal.post("/projects/AP/items", {
		...task("A task"),
		session,
		claim: true,
	});
	return portal.post(`/projects/AP/items/${body.item.id}/finish`, {
		session,
	});
}

export async function finishNewTasks(
	portal: Portal,
	count: number,
	session = 1,
): Promise<void> {
	for (let done = 0; done < count; done++) {
		await finishNewTask(portal, session);
	}
}
