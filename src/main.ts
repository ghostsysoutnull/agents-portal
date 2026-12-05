import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { serve } from "@hono/node-server";
import type { Hono } from "hono";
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
import { Reports } from "./record/reports.ts";
import { Runs } from "./record/runs.ts";
import { Sessions } from "./record/sessions.ts";
import { SignsOfLife } from "./record/signs-of-life.ts";
import { DEFAULT_SILENCE_LIMIT, Silence } from "./record/silence.ts";
import { WorkItems } from "./record/work-items.ts";
import { readSettings, type Settings } from "./settings.ts";

// Only this machine can reach the portal.
const HOSTNAME = "127.0.0.1";

// Also used by the tests, so that they run the record the portal runs.
export function assembleRecord(
	database: DatabaseSync,
	clock: Clock,
	silenceLimit: Temporal.Duration = DEFAULT_SILENCE_LIMIT,
): PortalRecord {
	const silence = new Silence(silenceLimit);
	const log = new EventLog(database, clock);
	const projects = new Projects(log);
	const workItems = new WorkItems(log, projects);
	const sessions = new Sessions(log, projects, silence);
	const claims = new Claims(log, workItems, sessions);
	const handoffs = new Handoffs({ log, workItems, sessions, claims });
	const signsOfLife = new SignsOfLife(log, sessions, claims);
	return {
		log,
		projects,
		workItems,
		sessions,
		claims,
		handoffs,
		notes: new Notes(log, workItems),
		briefings: new Briefings({ workItems, claims, handoffs, sessions }),
		signsOfLife,
		reports: new Reports(log, sessions, signsOfLife),
		runs: new Runs(log, silence),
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
	const settings = startingSettings();
	mkdirSync(dirname(settings.databaseFile), { recursive: true });
	const record = assembleRecord(
		new DatabaseSync(settings.databaseFile),
		{ now: () => Temporal.Now.instant() },
		settings.silenceLimit,
	);
	const { port } = settings;
	const allowedHosts = [`${HOSTNAME}:${port}`, `localhost:${port}`];
	const app = assembleApp(record, allowedHosts);
	serve({ fetch: app.fetch, hostname: HOSTNAME, port }, () => {
		console.log(startedLine(settings));
	});
}

// A setting that does not fit stops the start with its one line.
function startingSettings(): Settings {
	try {
		return readSettings(process.env);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	}
}

function startedLine({ port, databaseFile, silenceLimit }: Settings): string {
	const listens = `The portal listens on http://${HOSTNAME}:${port}/api, /mcp/{project} and /v1/logs`;
	const silence =
		Temporal.Duration.compare(silenceLimit, DEFAULT_SILENCE_LIMIT) !== 0
			? `, silence limit ${silenceLimit.total("minutes")} minutes`
			: "";
	return `${listens}, data file ${databaseFile}${silence}`;
}

if (import.meta.main) {
	start();
}
