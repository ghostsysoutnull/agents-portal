import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { serve } from "@hono/node-server";
import type { Hono } from "hono";
import { z } from "zod";
import { buildApp } from "./api/app.ts";
import type { PortalEnv } from "./api/portal-env.ts";
import type { PortalRecord } from "./api/portal-record.ts";
import { McpEndpoint } from "./mcp/mcp-endpoint.ts";
import { Briefings } from "./record/briefings.ts";
import { Claims } from "./record/claims.ts";
import type { Clock } from "./record/clock.ts";
import { EventLog } from "./record/event-log.ts";
import { Handoffs } from "./record/handoffs.ts";
import { Notes } from "./record/notes.ts";
import { Projects } from "./record/projects.ts";
import { Sessions } from "./record/sessions.ts";
import { SignsOfLife } from "./record/signs-of-life.ts";
import { WorkItems } from "./record/work-items.ts";

const DEFAULT_PORT = 4270;
// Only this machine can reach the portal.
const HOSTNAME = "127.0.0.1";
const DATA_FOLDER = new URL("../data/", import.meta.url);
const DATABASE_FILE = new URL("portal.sqlite", DATA_FOLDER);

const Port = z.coerce.number().int().positive();

// Also used by the tests, so that they run the record the portal runs.
export function assembleRecord(
	database: DatabaseSync,
	clock: Clock,
): PortalRecord {
	const log = new EventLog(database, clock);
	const projects = new Projects(log);
	const workItems = new WorkItems(log, projects);
	const sessions = new Sessions(log, projects);
	const claims = new Claims(log, workItems, sessions);
	const handoffs = new Handoffs({ log, workItems, sessions, claims });
	return {
		log,
		projects,
		workItems,
		sessions,
		claims,
		handoffs,
		notes: new Notes(log, workItems),
		briefings: new Briefings({ workItems, claims, handoffs, sessions }),
		signsOfLife: new SignsOfLife(log, sessions, claims),
	};
}

// Also used by the tests, so that they call the portal the portal serves.
export function assembleApp(
	record: PortalRecord,
	allowedHosts: readonly string[],
): Hono<PortalEnv> {
	return buildApp({
		record,
		allowedHosts,
		buildMcpEndpoint: (api) => new McpEndpoint(api),
	});
}

function start(): void {
	const port = Port.parse(process.env.PORT ?? DEFAULT_PORT);
	mkdirSync(DATA_FOLDER, { recursive: true });
	const record = assembleRecord(new DatabaseSync(DATABASE_FILE), {
		now: () => Temporal.Now.instant(),
	});
	const allowedHosts = [`${HOSTNAME}:${port}`, `localhost:${port}`];
	const app = assembleApp(record, allowedHosts);
	serve({ fetch: app.fetch, hostname: HOSTNAME, port }, () => {
		console.log(
			`The portal listens on http://${HOSTNAME}:${port}/api and /mcp/{project}`,
		);
	});
}

if (import.meta.main) {
	start();
}
