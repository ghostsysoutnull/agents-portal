import { Hono } from "hono";
import { requireJsonOnWrites, requireOwnHost } from "./door-checks.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { ProjectAddresses } from "./project-addresses.ts";
import {
	answerMcpMethodNotAllowed,
	answerNoAddress,
	answerRefusal,
} from "./refusals.ts";
import { SessionAddresses } from "./session-addresses.ts";
import { recordSignOfLifeOnReads } from "./session-reads.ts";
import { TelemetryAddress } from "./telemetry-address.ts";
import { WorkItemAddresses } from "./work-item-addresses.ts";

// The MCP tools of a project, served over HTTP.
export type McpEndpoint = {
	serve(request: Request, project: string): Promise<Response>;
};

export type AppSetup = {
	readonly record: PortalRecord;
	// Each as host and port, such as 127.0.0.1:4270.
	readonly allowedHosts: readonly string[];
	// The MCP tools call the REST API inside the process, so they are built
	// over it.
	readonly buildMcpEndpoint: (api: Hono<PortalEnv>) => McpEndpoint;
};

// The REST API under /api, the MCP tools under /mcp and the telemetry intake
// at /v1/logs, behind one door.
export function buildApp({
	record,
	allowedHosts,
	buildMcpEndpoint,
}: AppSetup): Hono<PortalEnv> {
	const api = buildApi(record);
	const mcp = buildMcpEndpoint(api);

	const app = new Hono<PortalEnv>();
	app.use(requireOwnHost(allowedHosts));
	app.use(requireJsonOnWrites);
	app.route("/api", api);
	app.post("/mcp/:project", (context) =>
		mcp.serve(context.req.raw, context.req.param("project")),
	);
	app.all("/mcp/:project", answerMcpMethodNotAllowed);
	new TelemetryAddress(record).addTo(app);
	app.notFound(answerNoAddress);
	app.onError(answerRefusal(record.projects));
	return app;
}

// The REST API on its own, without the door: it answers its refusals itself,
// so that it can be called inside the process.
function buildApi(record: PortalRecord): Hono<PortalEnv> {
	const api = new Hono<PortalEnv>();
	api.use("/projects/:project/*", recordSignOfLifeOnReads(record.signsOfLife));
	new ProjectAddresses(record).addTo(api);
	new WorkItemAddresses(record).addTo(api);
	new SessionAddresses(record).addTo(api);
	api.notFound(answerNoAddress);
	api.onError(answerRefusal(record.projects));
	return api;
}
