import { DatabaseSync } from "node:sqlite";
import type { Hono } from "hono";
import { buildApp } from "../../src/api/app.ts";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import { assembleRecord } from "../../src/main.ts";

export const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");

const ORIGIN = "http://127.0.0.1:4270";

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
	#now = noon;

	constructor() {
		const record = assembleRecord(new DatabaseSync(":memory:"), {
			now: () => this.#now,
		});
		this.#app = buildApp({
			record,
			allowedHosts: ["127.0.0.1:4270", "localhost:4270"],
		});
	}

	// Moves the clock to so many minutes after noon.
	atMinute(minutes: number): void {
		this.#now = noon.add({ minutes });
	}

	async get(path: string): Promise<Answer> {
		return this.request(`${ORIGIN}/api${path}`);
	}

	async post(path: string, body: object): Promise<Answer> {
		return this.request(`${ORIGIN}/api${path}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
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
