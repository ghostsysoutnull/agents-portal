import { Hono } from "hono";
import type { Logger } from "../logging/logger.ts";
import type { NotReachedTimes } from "../telegram/not-reached-times.ts";
import type { TelegramSetup } from "../telegram/telegram-setup.ts";
import type { WorktreeScript } from "../worktrees/worktree-script.ts";
import { ActivityAddress } from "./activity-address.ts";
import type { AddressLines } from "./address-lines.ts";
import { AddressesAddress, type RoutesOfApp } from "./addresses-address.ts";
import { AllProjectsActivityAddress } from "./all-projects-activity-address.ts";
import { API_MOUNT } from "./api-mount.ts";
import { ArchiveAddresses } from "./archive-addresses.ts";
import { CloneAddress } from "./clone-address.ts";
import { CloneReader } from "./clone-reader.ts";
import { ContextAddress } from "./context-address.ts";
import { CorrectionAddresses } from "./correction-addresses.ts";
import { requireJsonOnWrites, requireOwnHost } from "./door-checks.ts";
import { logAtTheDoor } from "./door-log.ts";
import { EpicAddresses } from "./epic-addresses.ts";
import { FindingAddresses } from "./finding-addresses.ts";
import type { Folders } from "./folders.ts";
import { HelpAddress } from "./help-address.ts";
import type { HelpPages } from "./help-pages.ts";
import {
	KeptSampleAnswers,
	NO_SAMPLE_ANSWERS,
	type SampleAnswersSource,
	type SampleRunSetup,
} from "./kept-sample-answers.ts";
import { MessageAddresses } from "./message-addresses.ts";
import type { PortalEnv } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { ProjectAddresses } from "./project-addresses.ts";
import { ProjectStanding } from "./project-standing.ts";
import { QuestionAddresses } from "./question-addresses.ts";
import { QuestionHold, type QuestionWait } from "./question-hold.ts";
import {
	answerMcpMethodNotAllowed,
	answerNoAddress,
	answerNoAddressOrPage,
	answerRefusal,
	type NoAddressPage,
	noAddressRefusal,
} from "./refusals.ts";
import type { ReportLines } from "./report-lines.ts";
import { RepositoryAddresses } from "./repository-addresses.ts";
import { RetrospectiveAddresses } from "./retrospective-addresses.ts";
import { ScenarioRoutes } from "./scenario-routes.ts";
import { SearchAddress } from "./search-address.ts";
import { SessionAddresses } from "./session-addresses.ts";
import { recordSignOfLifeOnReads } from "./session-reads.ts";
import { SetupAddress } from "./setup-address.ts";
import type { SetupGuide } from "./setup-guide.ts";
import { SliceAddresses } from "./slice-addresses.ts";
import { StandingsAddress } from "./standings-address.ts";
import { TelegramAddress } from "./telegram-address.ts";
import { TelemetryAddress } from "./telemetry-address.ts";
import { TimelineAddress } from "./timeline-address.ts";
import { TotalsAddress } from "./totals-address.ts";
import { WorkItemAddresses } from "./work-item-addresses.ts";
import { WorkItemChanges } from "./work-item-changes.ts";
import { WorktreeChangeAddresses } from "./worktree-change-addresses.ts";
import { WorktreeReportsAddress } from "./worktree-reports-address.ts";
import { WorktreeSessions } from "./worktree-sessions.ts";
import { WorktreesAddress } from "./worktrees-address.ts";

// The MCP tools of a project, served over HTTP.
export type McpEndpoint = {
	serve(request: Request, project: string): Promise<Response>;
};

// The portal's pages, each served as a whole HTML document.
export type ProjectPages = NoAddressPage & {
	serveProjects(): Promise<Response>;
	serveProject(project: string, search?: string): Promise<Response>;
	serveActivity(
		project: string,
		minutes?: string,
		models?: string,
	): Promise<Response>;
	serveQuality(project: string, days?: string): Promise<Response>;
	serveAllProjectsActivity(
		minutes?: string,
		models?: string,
	): Promise<Response>;
	serveItem(project: string, item: string): Promise<Response>;
	serveSlice(project: string, slice: string): Promise<Response>;
	serveEpic(project: string, epic: string): Promise<Response>;
	serveRetrospective(project: string, number: string): Promise<Response>;
	serveSession(project: string, number: string): Promise<Response>;
	serveWorktrees(project: string): Promise<Response>;
	serveSessions(project: string): Promise<Response>;
	// The project is the address's `project`, as given.
	servePagesAndApi(project?: string): Promise<Response>;
	// The name is the address's `page`, as given; the refusal is the door's
	// line for the address asked, for a name that is none of the list.
	serveHelp(name: string, refusalIfNone: string): Promise<Response>;
};

// The sending to Telegram and the reading from it, which run on their own
// once the portal listens.
export type TelegramTimer = {
	start(): void;
	stop(): void;
};

// The portal's app, and its sending to and reading from Telegram, which are
// not started yet.
export type BuiltPortal = {
	readonly app: Hono<PortalEnv>;
	readonly telegramTimer: TelegramTimer;
};

export type AppSetup = {
	readonly record: PortalRecord;
	// Each as host and port, such as 127.0.0.1:4270.
	readonly allowedHosts: readonly string[];
	readonly logger: Logger;
	readonly reportLines: ReportLines;
	readonly telegram: TelegramSetup;
	// Shared by the Activity address, the address of the switch and the
	// sender to Telegram.
	readonly notReached: NotReachedTimes;
	readonly questionWait: QuestionWait;
	readonly setupGuide: SetupGuide;
	readonly helpPages: HelpPages;
	readonly worktreeScript: WorktreeScript;
	// The whole path of the portal's own copy of the worktree script.
	readonly worktreeScriptFile: string;
	// Whether a folder of a clone is there, outside the script.
	readonly folders: Folders;
	// The line of text for each address, which GET /addresses joins with the
	// app's routes.
	readonly addressLines: AddressLines;
	// What makes the portal whose answers GET /addresses shows. Left out, no
	// address has an answer.
	readonly sampleRun?: SampleRunSetup;
	// The MCP tools call the REST API inside the process, so they are built
	// over it.
	readonly buildMcpEndpoint: (api: Hono<PortalEnv>) => McpEndpoint;
	// The pages read the REST API inside the process too.
	readonly buildPages: (api: Hono<PortalEnv>) => ProjectPages;
	// The sender to Telegram reads the REST API inside the process too. The
	// reader from Telegram reaches the record directly: no address writes an
	// answer from Telegram.
	readonly buildTelegramTimer: (api: Hono<PortalEnv>) => TelegramTimer;
};

// The REST API under /api, the MCP tools under /mcp, the telemetry intake at
// /v1/logs, and the pages and the setup guide at the root, behind one door.
// The page of pages and API is at /api itself, which the API does not answer.
export function buildApp({
	record,
	allowedHosts,
	logger,
	reportLines,
	telegram,
	notReached,
	questionWait,
	setupGuide,
	helpPages,
	worktreeScript,
	worktreeScriptFile,
	folders,
	addressLines,
	sampleRun,
	buildMcpEndpoint,
	buildPages,
	buildTelegramTimer,
}: AppSetup): BuiltPortal {
	const app = new Hono<PortalEnv>();
	const api = buildApi({
		record,
		telegram,
		notReached,
		questionWait,
		logger,
		helpPages,
		worktreeScript,
		worktreeScriptFile,
		folders,
		addressLines,
		samples: samplesOf({ sampleRun, addressLines, logger }),
		routesOfApp: () => app.routes,
	});
	const mcp = buildMcpEndpoint(api);
	const pages = buildPages(api);

	app.use(logAtTheDoor(logger));
	app.use(requireOwnHost(allowedHosts));
	app.use(requireJsonOnWrites);
	app.route(API_MOUNT, api);
	app.post("/mcp/:project", (context) =>
		mcp.serve(context.req.raw, context.req.param("project")),
	);
	app.all("/mcp/:project", answerMcpMethodNotAllowed);
	new TelemetryAddress(record, reportLines).addTo(app);
	new SetupAddress(setupGuide).addTo(app);
	new HelpAddress(helpPages).addRedirectTo(app);
	app.get("/", () => pages.serveProjects());
	app.get("/api", (context) =>
		pages.servePagesAndApi(context.req.query("project")),
	);
	app.get("/help/:page", (context) =>
		pages.serveHelp(context.req.param("page"), noAddressRefusal(context)),
	);
	app.get("/activity", (context) =>
		pages.serveAllProjectsActivity(
			context.req.query("minutes"),
			context.req.query("models"),
		),
	);
	app.get("/projects/:project", (context) =>
		pages.serveProject(
			context.req.param("project"),
			context.req.query("search"),
		),
	);
	app.get("/projects/:project/activity", (context) =>
		pages.serveActivity(
			context.req.param("project"),
			context.req.query("minutes"),
			context.req.query("models"),
		),
	);
	app.get("/projects/:project/totals", (context) =>
		pages.serveQuality(context.req.param("project"), context.req.query("days")),
	);
	app.get("/projects/:project/worktrees", (context) =>
		pages.serveWorktrees(context.req.param("project")),
	);
	app.get("/projects/:project/sessions", (context) =>
		pages.serveSessions(context.req.param("project")),
	);
	app.get("/projects/:project/items/:item", (context) =>
		pages.serveItem(context.req.param("project"), context.req.param("item")),
	);
	app.get("/projects/:project/slices/:slice", (context) =>
		pages.serveSlice(context.req.param("project"), context.req.param("slice")),
	);
	app.get("/projects/:project/epics/:epic", (context) =>
		pages.serveEpic(context.req.param("project"), context.req.param("epic")),
	);
	app.get("/projects/:project/retrospectives/:retrospective", (context) =>
		pages.serveRetrospective(
			context.req.param("project"),
			context.req.param("retrospective"),
		),
	);
	app.get("/projects/:project/sessions/:session", (context) =>
		pages.serveSession(
			context.req.param("project"),
			context.req.param("session"),
		),
	);
	app.notFound(answerNoAddressOrPage(pages));
	app.onError(answerRefusal(record.projects));
	return { app, telegramTimer: buildTelegramTimer(api) };
}

type ApiSetup = Pick<
	AppSetup,
	| "record"
	| "telegram"
	| "notReached"
	| "questionWait"
	| "logger"
	| "helpPages"
	| "worktreeScript"
	| "worktreeScriptFile"
	| "folders"
	| "addressLines"
> & {
	readonly samples: SampleAnswersSource;
	readonly routesOfApp: RoutesOfApp;
};

// The run of the scenario on the sample portal, at the addresses of the API
// that have a line.
function samplesOf({
	sampleRun,
	addressLines,
	logger,
}: Pick<
	AppSetup,
	"sampleRun" | "addressLines" | "logger"
>): SampleAnswersSource {
	if (sampleRun === undefined) {
		return NO_SAMPLE_ANSWERS;
	}
	const routes = new ScenarioRoutes(
		addressLines.api.flatMap(({ lines }) => lines),
	);
	return new KeptSampleAnswers({ ...sampleRun, routes, logger });
}

// The REST API on its own, without the door: it answers its refusals itself,
// so that it can be called inside the process.
function buildApi({
	record,
	telegram,
	notReached,
	questionWait,
	logger,
	helpPages,
	worktreeScript,
	worktreeScriptFile,
	folders,
	addressLines,
	samples,
	routesOfApp,
}: ApiSetup): Hono<PortalEnv> {
	const api = new Hono<PortalEnv>();
	api.use("/projects/:project/*", recordSignOfLifeOnReads(record.signsOfLife));
	new ProjectAddresses(record, new ProjectStanding(record)).addTo(api);
	new WorkItemAddresses(record).addTo(api);
	const workItemChanges = new WorkItemChanges(record);
	new ArchiveAddresses(record.archive, workItemChanges).addTo(api);
	new CorrectionAddresses(record, workItemChanges).addTo(api);
	new FindingAddresses(record).addTo(api);
	new SliceAddresses(record).addTo(api);
	new EpicAddresses(record).addTo(api);
	new SessionAddresses(record).addTo(api);
	new ContextAddress(record).addTo(api);
	new StandingsAddress(record).addTo(api);
	new AllProjectsActivityAddress(record).addTo(api);
	new ActivityAddress({
		record,
		connectionFile: telegram.connectionFile,
		notReached,
	}).addTo(api);
	new TimelineAddress(record).addTo(api);
	new TotalsAddress(record).addTo(api);
	new RepositoryAddresses(record).addTo(api);
	new CloneAddress({ record, worktreeScript, folders }).addTo(api);
	new WorktreeReportsAddress(record).addTo(api);
	const cloneReader = new CloneReader({ record, worktreeScript, folders });
	const worktreeSessions = new WorktreeSessions(record, folders);
	new WorktreesAddress({
		record,
		cloneReader,
		worktreeSessions,
		scriptFile: worktreeScriptFile,
	}).addTo(api);
	new WorktreeChangeAddresses({
		record,
		cloneReader,
		worktreeSessions,
		worktreeScript,
	}).addTo(api);
	new RetrospectiveAddresses(record).addTo(api);
	new SearchAddress(record).addTo(api);
	new HelpAddress(helpPages).addTo(api);
	new TelegramAddress({ record, telegram, notReached, logger }).addTo(api);
	new QuestionAddresses({
		record,
		hold: new QuestionHold(questionWait),
	}).addTo(api);
	new MessageAddresses(record).addTo(api);
	new AddressesAddress({
		clock: record.log,
		lines: addressLines,
		routesOfApp,
		samples,
	}).addTo(api);
	api.notFound(answerNoAddress);
	api.onError(answerRefusal(record.projects));
	return api;
}
