import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { serve } from "@hono/node-server";
import type { Hono } from "hono";
import { ADDRESS_LINES, type AddressLines } from "./api/address-lines.ts";
import {
	type AppSetup,
	type BuiltPortal,
	buildApp,
	type TelegramTimer,
} from "./api/app.ts";
import { DISK_FOLDERS, type Folders, NAMED_FOLDERS } from "./api/folders.ts";
import { HelpPages } from "./api/help-pages.ts";
import {
	InMemorySamplePortal,
	SAMPLE_HOST,
} from "./api/in-memory-sample-portal.ts";
import { SAMPLE_RUN_LIMIT } from "./api/kept-sample-answers.ts";
import type { PortalEnv } from "./api/portal-env.ts";
import type { PortalRecord } from "./api/portal-record.ts";
import { type QuestionWait, questionWaitFor } from "./api/question-hold.ts";
import { ReportLines } from "./api/report-lines.ts";
import { SampleClock } from "./api/sample-clock.ts";
import type { SamplePortal } from "./api/sample-portal.ts";
import { SetupGuide } from "./api/setup-guide.ts";
import type { LogOutput } from "./logging/log-output.ts";
import { Logger } from "./logging/logger.ts";
import { McpEndpoint } from "./mcp/mcp-endpoint.ts";
import { Pages } from "./pages/pages.ts";
import { PAGES_AND_API_ADDRESS } from "./pages/project-paths.ts";
import { ActivityFeed } from "./record/activity-feed.ts";
import { Archive } from "./record/archive.ts";
import { Briefings } from "./record/briefings.ts";
import { Claims } from "./record/claims.ts";
import type { Clock } from "./record/clock.ts";
import { Clones } from "./record/clones.ts";
import { Commits } from "./record/commits.ts";
import { EpicStandings } from "./record/epic-standings.ts";
import { Epics } from "./record/epics.ts";
import { EventLog } from "./record/event-log.ts";
import { FaultKinds } from "./record/fault-kinds.ts";
import { FindingModels } from "./record/finding-models.ts";
import { Findings } from "./record/findings.ts";
import { Handoffs } from "./record/handoffs.ts";
import { HumanSpokeTimes } from "./record/human-spoke-times.ts";
import { Messages } from "./record/messages.ts";
import { Notes } from "./record/notes.ts";
import { ProjectReadings } from "./record/project-readings.ts";
import { Projects } from "./record/projects.ts";
import { Questions } from "./record/questions.ts";
import { RecentSessions } from "./record/recent-sessions.ts";
import { Reports } from "./record/reports.ts";
import { RetrospectiveDetails } from "./record/retrospective-detail.ts";
import { RetrospectivePeriods } from "./record/retrospective-periods.ts";
import { Retrospectives } from "./record/retrospectives.ts";
import { Rework } from "./record/rework.ts";
import { Runs } from "./record/runs.ts";
import { Search } from "./record/search.ts";
import { SessionContexts } from "./record/session-contexts.ts";
import { Sessions } from "./record/sessions.ts";
import { SignsOfLife } from "./record/signs-of-life.ts";
import { DEFAULT_SILENCE_LIMIT, Silence } from "./record/silence.ts";
import { SliceStandings } from "./record/slice-standings.ts";
import { Slices } from "./record/slices.ts";
import { Suggestions } from "./record/suggestions.ts";
import { TelegramSwitch } from "./record/telegram-switch.ts";
import { Timeline } from "./record/timeline.ts";
import { Times } from "./record/times.ts";
import { ToolCalls } from "./record/tool-calls.ts";
import { Totals } from "./record/totals.ts";
import { WorkItems } from "./record/work-items.ts";
import { WorkSinceLast } from "./record/work-since-last.ts";
import { WorktreeChanges } from "./record/worktree-changes.ts";
import {
	DEFAULT_PORT,
	portalFolder,
	readSettings,
	type Settings,
} from "./settings.ts";
import { stopOnSignals } from "./stop-on-signals.ts";
import { ConnectionFile } from "./telegram/connection-file.ts";
import { KeptQuestions } from "./telegram/kept-questions.ts";
import { KeptReadPoint } from "./telegram/kept-read-point.ts";
import { KeptSends } from "./telegram/kept-sends.ts";
import { NotReachedTimes } from "./telegram/not-reached-times.ts";
import { PassTimer, TELEGRAM_PASS_WAIT } from "./telegram/pass-timer.ts";
import { QuestionFile } from "./telegram/question-file.ts";
import { ReadPointFile } from "./telegram/read-point-file.ts";
import { ReaderLoop, TELEGRAM_ROUND_WAIT } from "./telegram/reader-loop.ts";
import { SentFile } from "./telegram/sent-file.ts";
import { TelegramReader } from "./telegram/telegram-reader.ts";
import { TelegramSender } from "./telegram/telegram-sender.ts";
import {
	NOTHING_CONNECTED,
	type TelegramSetup,
} from "./telegram/telegram-setup.ts";
import {
	RunningScripts,
	SCRIPT_STOP_GRACE,
} from "./worktrees/running-scripts.ts";
import { SampleScriptRunner } from "./worktrees/sample-script-runner.ts";
import { scriptEnvironmentOf } from "./worktrees/script-environment.ts";
import { ScriptRunner } from "./worktrees/script-runner.ts";
import {
	WORKTREE_CHANGE_LIMIT,
	WORKTREE_LIST_LIMIT,
	WorktreeScript,
} from "./worktrees/worktree-script.ts";

// Only this machine can reach the portal.
const HOSTNAME = "127.0.0.1";

// The address the portal answers at, which the setup guide names.
function portalAddressOf(port: number): string {
	return `http://${HOSTNAME}:${port}`;
}

// Also used by the tests, so that they run the record the portal runs.
export function assembleRecord(
	database: DatabaseSync,
	clock: Clock,
	silenceLimit: Temporal.Duration = DEFAULT_SILENCE_LIMIT,
): PortalRecord {
	const silence = new Silence(silenceLimit);
	const log = new EventLog(database, clock);
	const readings = new ProjectReadings(log, silence);
	const projects = new Projects(log, readings);
	const slices = new Slices(log, projects);
	const epics = new Epics(log, projects);
	const workItems = new WorkItems(log, projects, readings);
	const sessions = new Sessions(log, projects, readings);
	const claims = new Claims({ log, workItems, sessions, readings });
	const handoffs = new Handoffs({ log, workItems, sessions, claims });
	const signsOfLife = new SignsOfLife(log, sessions, claims);
	const runs = new Runs(readings);
	const telegramSwitch = new TelegramSwitch(log, readings);
	const faultKinds = new FaultKinds(log, projects);
	const activityFeed = new ActivityFeed(log, readings);
	const retrospectives = new Retrospectives({
		log,
		workItems,
		sessions,
		claims,
		faultKinds,
		suggestions: new Suggestions({ log, faultKinds, readings }),
	});
	return {
		log,
		projects,
		workItems,
		slices,
		sliceStandings: new SliceStandings(slices, workItems),
		epics,
		epicStandings: new EpicStandings(epics, workItems),
		sessions,
		humanSpokeTimes: new HumanSpokeTimes(readings),
		sessionContexts: new SessionContexts(sessions, readings),
		claims,
		archive: new Archive({ log, workItems, claims, slices, epics }),
		handoffs,
		notes: new Notes(log, workItems),
		findings: new Findings(log, workItems),
		findingModels: new FindingModels(readings),
		briefings: new Briefings({ workItems, claims, handoffs, sessions }),
		signsOfLife,
		reports: new Reports(log, sessions, signsOfLife),
		runs,
		recentSessions: new RecentSessions(sessions, readings),
		times: new Times(readings),
		rework: new Rework(readings),
		toolCalls: new ToolCalls(log, sessions, runs),
		totals: new Totals(log, projects, readings),
		activityFeed,
		timeline: new Timeline({ log, readings, sessions, activityFeed }),
		commits: new Commits(log, projects, readings),
		clones: new Clones(log, projects),
		worktreeChanges: new WorktreeChanges(log, projects),
		search: new Search(log, readings),
		telegramSwitch,
		retrospectives,
		workSinceLast: new WorkSinceLast(projects, readings),
		retrospectivePeriods: new RetrospectivePeriods(projects, readings),
		retrospectiveDetails: new RetrospectiveDetails(
			projects,
			readings,
			retrospectives,
		),
		questions: new Questions({
			log,
			sessions,
			claims,
			readings,
		}),
		messages: new Messages({ log, sessions, claims, readings }),
	};
}

export type AppAssembly = {
	readonly record: PortalRecord;
	readonly allowedHosts: readonly string[];
	readonly clock: Clock;
	// The pages and the log lines show their times as clock times of this
	// time zone.
	readonly timeZone: string;
	readonly output: LogOutput;
	// Nothing is connected, and nothing is sent, when it is left out.
	readonly telegram?: TelegramAssembly;
	// Left out, it fits the default silence limit.
	readonly questionWait?: QuestionWait;
	// The port the portal listens on and the folder its code runs from, which
	// the setup guide and the line that makes a clone known name. Left out,
	// they are the default port and the folder of this code.
	readonly port?: number;
	readonly folder?: string;
	// Left out, it is the portal's own copy of the script, in the templates
	// of that folder, whose runs nothing stops but their limits.
	readonly worktreeScript?: WorktreeScript;
	// The whole path of the script, as the answers name it. Left out, it is
	// the portal's own copy, in the templates of that folder.
	readonly worktreeScriptFile?: string;
	// Left out, it is the portal's own table of lines.
	readonly addressLines?: AddressLines;
	// Left out, it is the disk.
	readonly folders?: Folders;
	// What makes the portal whose answers GET /addresses shows, and how long
	// the run on it may take. Left out, no address has an answer.
	readonly makeSamplePortal?: SamplePortalAssembler;
	readonly sampleRunLimit?: Temporal.Duration;
};

// What a sample portal is put together with: what the portal that makes it
// has.
export type SamplePortalSetup = {
	readonly port: number;
	readonly folder: string;
	readonly addressLines: AddressLines;
};

export type SamplePortalAssembler = (setup: SamplePortalSetup) => SamplePortal;

// What the portal is handed to reach Telegram, to send what happens and the
// questions, and to read the answers.
export type TelegramAssembly = TelegramSetup & {
	readonly sentFile: SentFile;
	readonly questionFile: QuestionFile;
	readonly readPointFile: ReadPointFile;
	// How long after a pass of the sender has ended the next one runs.
	readonly passWait: Temporal.Duration;
	// How long after a round of the reader that made no call, or failed, the
	// next one runs.
	readonly roundWait: Temporal.Duration;
};

// For a portal handed no Telegram: it never sends and never reads.
const NO_TELEGRAM_TIMER: TelegramTimer = {
	start: () => undefined,
	stop: () => undefined,
};

// Also used by the tests, so that they call the portal the portal serves.
export function assembleApp(assembly: AppAssembly): Hono<PortalEnv> {
	return assemblePortal(assembly).app;
}

// The built portal, and the one place in memory of the times since when
// each project does not reach Telegram, which a test hands a sender of its
// own.
export type AssembledPortal = BuiltPortal & {
	readonly notReached: NotReachedTimes;
};

// Also used by the tests, so that they run the sending the portal runs.
export function assemblePortal({
	record,
	allowedHosts,
	clock,
	timeZone,
	output,
	telegram,
	questionWait = questionWaitFor(DEFAULT_SILENCE_LIMIT),
	port = DEFAULT_PORT,
	folder = portalFolder(),
	worktreeScriptFile = worktreeScriptFileIn(folder),
	worktreeScript = worktreeScriptOf(
		worktreeScriptFile,
		new RunningScripts(SCRIPT_STOP_GRACE),
	),
	addressLines = ADDRESS_LINES,
	folders = DISK_FOLDERS,
	makeSamplePortal,
	sampleRunLimit = SAMPLE_RUN_LIMIT,
}: AppAssembly): AssembledPortal {
	const logger = new Logger({ output, clock, timeZone });
	const notReached = new NotReachedTimes(clock);
	const built = buildApp({
		record,
		allowedHosts,
		logger,
		reportLines: new ReportLines(logger),
		telegram: telegram ?? NOTHING_CONNECTED,
		notReached,
		questionWait,
		setupGuide: new SetupGuide({
			portalAddress: portalAddressOf(port),
			portalFolder: folder,
		}),
		helpPages: new HelpPages({
			portalAddress: portalAddressOf(port),
			portalFolder: folder,
		}),
		worktreeScript,
		worktreeScriptFile,
		folders,
		addressLines,
		...sampleRunOf(makeSamplePortal, {
			setup: { port, folder, addressLines },
			limit: sampleRunLimit,
		}),
		buildMcpEndpoint: (api) => new McpEndpoint({ api, logger }),
		buildPages: (api) => new Pages(api, timeZone),
		buildTelegramTimer: (api) =>
			telegram === undefined
				? NO_TELEGRAM_TIMER
				: telegramTimerOf({
						api,
						record,
						clock,
						telegram,
						notReached,
						logger,
					}),
	});
	return { ...built, notReached };
}

// A sample portal is made with what the portal that makes it has, when it
// makes one.
function sampleRunOf(
	makeSamplePortal: SamplePortalAssembler | undefined,
	{ setup, limit }: { setup: SamplePortalSetup; limit: Temporal.Duration },
): Pick<AppSetup, "sampleRun"> {
	return makeSamplePortal === undefined
		? {}
		: { sampleRun: { makePortal: () => makeSamplePortal(setup), limit } };
}

// The script's path in the sample portal's answers: the same on every
// machine, and no folder of this one.
const SAMPLE_SCRIPT_FILE =
	"/home/me/agents-portal/templates/worktree-script.py";

// The sample portal prints nothing.
const NO_OUTPUT: LogOutput = { print: () => undefined };

// A request for a question is held no time.
const NO_QUESTION_WAIT: QuestionWait = {
	hold: new Temporal.Duration(),
	second: Temporal.Duration.from({ seconds: 1 }),
};

// Also used by the tests. The portal whose answers GET /addresses shows: put
// together as the real one is, on a record of its own in memory, with a fixed
// clock, no Telegram, no timer, a worktree script and folders that touch no
// disk, and no sample portal of its own.
export function assembleSamplePortal({
	port,
	folder,
	addressLines,
}: SamplePortalSetup): SamplePortal {
	const database = new DatabaseSync(":memory:");
	const clock = new SampleClock();
	const scriptRunner = new SampleScriptRunner();
	const { app } = assemblePortal({
		record: assembleRecord(database, clock),
		allowedHosts: [SAMPLE_HOST],
		clock,
		timeZone: clock.timeZone,
		output: NO_OUTPUT,
		questionWait: NO_QUESTION_WAIT,
		port,
		folder,
		worktreeScriptFile: SAMPLE_SCRIPT_FILE,
		worktreeScript: new WorktreeScript({
			list: scriptRunner,
			change: scriptRunner,
		}),
		addressLines,
		folders: NAMED_FOLDERS,
	});
	return new InMemorySamplePortal({
		app,
		clock,
		close: () => database.close(),
	});
}

// The copy of the worktree script in the templates of the portal's own code,
// which is always the copy of the code it runs.
function worktreeScriptFileIn(folder: string): string {
	return join(folder, "templates", "worktree-script.py");
}

// The script's list and its changes run with a limit each, and the portal
// stops what runs of them through the running scripts.
function worktreeScriptOf(
	script: string,
	runningScripts: RunningScripts,
): WorktreeScript {
	const runnerWithin = (limit: Temporal.Duration) =>
		new ScriptRunner({
			script,
			limit,
			environment: scriptEnvironmentOf(process.env),
			runningScripts,
		});
	return new WorktreeScript({
		list: runnerWithin(WORKTREE_LIST_LIMIT),
		change: runnerWithin(WORKTREE_CHANGE_LIMIT),
	});
}

type TelegramTimerAssembly = {
	readonly api: Hono<PortalEnv>;
	readonly record: PortalRecord;
	readonly clock: Clock;
	readonly telegram: TelegramAssembly;
	readonly notReached: NotReachedTimes;
	readonly logger: Logger;
};

// The sender's passes and the reader's rounds, started and stopped together.
// They share what is kept of the questions: the reader matches a reply to
// the message the sender sent.
function telegramTimerOf(assembly: TelegramTimerAssembly): TelegramTimer {
	const { telegram, logger } = assembly;
	const keptQuestions = new KeptQuestions(telegram.questionFile, logger);
	const passTimer = senderTimerOf(assembly, keptQuestions);
	const readerLoop = readerLoopOf(assembly, keptQuestions);
	return {
		start: () => {
			passTimer.start();
			readerLoop.start();
		},
		stop: () => {
			passTimer.stop();
			readerLoop.stop();
		},
	};
}

function senderTimerOf(
	{ api, telegram, notReached, logger }: TelegramTimerAssembly,
	keptQuestions: KeptQuestions,
): PassTimer {
	const sender = new TelegramSender({
		api,
		telegram,
		kept: new KeptSends(telegram.sentFile, logger),
		keptQuestions,
		notReached,
		logger,
	});
	return new PassTimer({
		pass: () => sender.pass(),
		wait: telegram.passWait,
		logger,
	});
}

function readerLoopOf(
	{ record, clock, telegram, logger }: TelegramTimerAssembly,
	keptQuestions: KeptQuestions,
): ReaderLoop {
	const reader = new TelegramReader({
		telegram,
		record,
		keptQuestions,
		keptReadPoint: new KeptReadPoint({
			file: telegram.readPointFile,
			clock,
			logger,
		}),
		logger,
	});
	return new ReaderLoop({ reader, wait: telegram.roundWait, logger });
}

// The one place that prints the portal's log lines.
const STANDARD_OUTPUT: LogOutput = { print: (line) => console.log(line) };

function start(): void {
	const settings = startingSettings();
	mkdirSync(dirname(settings.databaseFile), { recursive: true });
	const timeZone = Temporal.Now.timeZoneId();
	const clock: Clock = { now: () => Temporal.Now.instant(), timeZone };
	const record = assembleRecord(
		new DatabaseSync(settings.databaseFile),
		clock,
		settings.silenceLimit,
	);
	const { port } = settings;
	const { app, telegramTimer } = assemblePortal({
		record,
		allowedHosts: [`${HOSTNAME}:${port}`, `localhost:${port}`],
		clock,
		timeZone,
		output: STANDARD_OUTPUT,
		telegram: {
			connectionFile: ConnectionFile.besideRecord(settings.databaseFile),
			apiUrl: settings.telegramApiUrl,
			sentFile: SentFile.besideRecord(settings.databaseFile),
			questionFile: QuestionFile.besideRecord(settings.databaseFile),
			readPointFile: ReadPointFile.besideRecord(settings.databaseFile),
			passWait: TELEGRAM_PASS_WAIT,
			roundWait: TELEGRAM_ROUND_WAIT,
		},
		questionWait: questionWaitFor(settings.silenceLimit),
		port,
		worktreeScript: worktreeScriptStoppedWithThePortal(),
		makeSamplePortal: assembleSamplePortal,
	});
	serve({ fetch: app.fetch, hostname: HOSTNAME, port }, () => {
		console.log(startedLine(settings));
		telegramTimer.start();
	});
}

// The portal's own copy of the script, every run of which the portal stops
// when it is stopped itself.
function worktreeScriptStoppedWithThePortal(): WorktreeScript {
	const runningScripts = new RunningScripts(SCRIPT_STOP_GRACE);
	stopOnSignals(runningScripts);
	return worktreeScriptOf(worktreeScriptFileIn(portalFolder()), runningScripts);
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

// Exported for its test.
export function startedLine({
	port,
	databaseFile,
	silenceLimit,
}: Settings): string {
	const address = portalAddressOf(port);
	const listens = `The portal listens on ${address}, every page and address is listed at ${address}${PAGES_AND_API_ADDRESS}`;
	const silence =
		Temporal.Duration.compare(silenceLimit, DEFAULT_SILENCE_LIMIT) !== 0
			? `, silence limit ${silenceLimit.total("minutes")} minutes`
			: "";
	return `${listens}, data file ${databaseFile}${silence}`;
}

if (import.meta.main) {
	start();
}
