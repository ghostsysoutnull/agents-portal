import type { AddressInfo } from "node:net";
import { createServer } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { type ServerType, serve } from "@hono/node-server";
import type { Hono } from "hono";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";

const HOSTNAME = "127.0.0.1";

// A port that nothing listens on, at the moment it is asked for.
export async function freePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, HOSTNAME, resolve));
	const { port } = server.address() as AddressInfo;
	await new Promise((resolve) => server.close(resolve));
	return port;
}

// The url of the portal's MCP server for a project, as a repository registers it.
export function mcpUrl(port: number, project: string): string {
	return `http://${HOSTNAME}:${port}/mcp/${project}`;
}

// The portal's app with its record in memory, served on a free port as the
// real portal is, with the project AP. It counts the states it is sent.
export class ServedPortal {
	readonly port: number;
	readonly #app: Hono<PortalEnv>;
	#server: ServerType | undefined;
	#statesPosted = 0;

	private constructor(port: number) {
		this.port = port;
		const clock = { now: () => Temporal.Now.instant() };
		this.#app = assembleApp({
			record: assembleRecord(new DatabaseSync(":memory:"), clock),
			allowedHosts: [`${HOSTNAME}:${port}`],
			clock,
			timeZone: "UTC",
			output: { print: () => {} },
		});
	}

	static async start(): Promise<ServedPortal> {
		const portal = new ServedPortal(await freePort());
		await portal.listen();
		await portal.post("/projects", { key: "AP", name: "Agents Portal" });
		return portal;
	}

	// Serves the same record again, on the same port.
	async listen(): Promise<void> {
		await new Promise<void>((resolve) => {
			this.#server = serve(
				{
					fetch: (request, env) => {
						this.#countState(request);
						return this.#app.fetch(request, env);
					},
					hostname: HOSTNAME,
					port: this.port,
				},
				() => resolve(),
			);
		});
	}

	async stop(): Promise<void> {
		const server = this.#server;
		if (server === undefined) {
			return;
		}
		this.#server = undefined;
		await new Promise((resolve) => server.close(resolve));
	}

	mcpUrl(project = "AP"): string {
		return mcpUrl(this.port, project);
	}

	// How many states the portal has been sent, refused ones included.
	statesPosted(): number {
		return this.#statesPosted;
	}

	// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it asked for.
	async get(path: string): Promise<any> {
		const response = await fetch(this.#url(path));
		return response.json();
	}

	// The project AP's commits, newest first.
	// biome-ignore lint/suspicious/noExplicitAny: as get.
	async commits(): Promise<any[]> {
		return (await this.get("/projects/AP/commits")).commits;
	}

	// The project AP's events, oldest first.
	// biome-ignore lint/suspicious/noExplicitAny: as get.
	async events(kind: string): Promise<any[]> {
		const { events } = await this.get("/projects/AP/events");
		return events.filter((event: { kind: string }) => event.kind === kind);
	}

	async post(path: string, body: object): Promise<void> {
		await fetch(this.#url(path), {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	#url(path: string): string {
		return `http://${HOSTNAME}:${this.port}/api${path}`;
	}

	#countState(request: Request): void {
		if (request.method === "POST" && request.url.endsWith("/repository")) {
			this.#statesPosted += 1;
		}
	}
}
