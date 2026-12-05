import { Hono } from "hono";
import { requireJsonOnWrites, requireOwnHost } from "./door-checks.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { ProjectAddresses } from "./project-addresses.ts";
import { answerNoAddress, answerRefusal } from "./refusals.ts";
import { SessionAddresses } from "./session-addresses.ts";
import { recordSignOfLifeOnReads } from "./session-reads.ts";
import { WorkItemAddresses } from "./work-item-addresses.ts";

export type AppSetup = {
	readonly record: PortalRecord;
	// Each as host and port, such as 127.0.0.1:4270.
	readonly allowedHosts: readonly string[];
};

// The REST API, under /api.
export function buildApp({ record, allowedHosts }: AppSetup): Hono<PortalEnv> {
	const api = new Hono<PortalEnv>();
	api.use("/projects/:project/*", recordSignOfLifeOnReads(record.signsOfLife));
	new ProjectAddresses(record).addTo(api);
	new WorkItemAddresses(record).addTo(api);
	new SessionAddresses(record).addTo(api);

	const app = new Hono<PortalEnv>();
	app.use(requireOwnHost(allowedHosts));
	app.use(requireJsonOnWrites);
	app.route("/api", api);
	app.notFound(answerNoAddress);
	app.onError(answerRefusal(record.projects));
	return app;
}
