// Usage: node tools/time-answers.ts <record.sqlite> <size> [--save <dir>] [--new-report] [--project AP] [--item AP-33]
//
// Copies the record into a scratch folder and, when <size> is above the copy's
// count of events, grows the copy to about <size> events by repeating its reports.
// Starts a second portal on a free port, on the copy, and asks each answer five
// times. Prints the first answer's time after the start, the middle time of
// each answer, and the memory the portal takes. Stops the portal and removes
// the copy when it is done, on an error and on Ctrl-C too.
// With --save, each answer's body is also written to <dir>/<answer>.json. The
// portal's clock always stands still, an hour after the copy's last event, so two
// runs on the same record can be compared byte for byte. The timeline is asked of
// a second portal on the same copy whose clock stands at the copy's last event,
// since an hour later no session is live and every window is empty. The first
// answer after the start and the memory are still those of the first portal.
// With --new-report, one report is recorded into the copy before each time an
// answer is asked, one second after the one before. The answers then differ from
// run to run, so it is not used with --save.
import { type ChildProcess, spawn } from "node:child_process";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const TIMES_ASKED = 5;
const MS_PER_SECOND = 1000;
const SECOND_DIGITS = 3;
const START_WAIT_MS = 30_000;
const STOP_WAIT_MS = 5_000;
const LISTENING_LINE = "The portal listens";
const MS_AFTER_LAST_EVENT = 3_600_000;
const MS_AT_LAST_EVENT = 0;
const KILOBYTES_PER_MEGABYTE = 1024;
const MEGABYTE_DIGITS = 1;
const EXIT_AFTER_SIGINT = 130;
const EXIT_AFTER_SIGTERM = 143;
const MAIN_FILE = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const FIXED_CLOCK = fileURLToPath(new URL("fixed-clock.ts", import.meta.url));
const REPORT_KINDS = "('model-request-reported', 'tool-run-reported')";
const USAGE =
	"Usage: time-answers.sh <record.sqlite> <size> [--save <dir>] [--new-report] [--project AP] [--item AP-33]";

type Options = {
	readonly record: string;
	readonly size: number;
	readonly project: string;
	readonly item: string;
	readonly saveDir: string | undefined;
	readonly isNewReportWanted: boolean;
};

type Answer = {
	readonly name: string;
	readonly address: string;
	// Asked of the portal whose clock stands at the copy's last event.
	readonly isAtLastEvent?: true;
};

type Copy = { readonly session: string; readonly lastEventAt: string };

function readOptions(args: readonly string[]): Options {
	const [record, size, ...flags] = args;
	if (record === undefined || !/^\d+$/.test(size ?? "")) {
		throw new Error(USAGE);
	}
	const flagValue = (name: string): string | undefined => {
		const at = flags.indexOf(name);
		return at === -1 ? undefined : flags[at + 1];
	};
	const saveDir = flagValue("--save");
	if (saveDir !== undefined && flags.includes("--new-report")) {
		throw new Error(`--save and --new-report do not go together. ${USAGE}`);
	}
	return {
		record: resolve(record),
		size: Number(size),
		project: flagValue("--project") ?? "AP",
		item: flagValue("--item") ?? "AP-33",
		saveDir: saveDir === undefined ? undefined : resolve(saveDir),
		isNewReportWanted: flags.includes("--new-report"),
	};
}

async function main(): Promise<void> {
	const options = readOptions(process.argv.slice(2));
	const scratch = mkdtempSync(join(tmpdir(), "time-answers-"));
	const running: { portals: ChildProcess[] } = { portals: [] };
	const cleanUp = async (): Promise<void> => {
		await Promise.all(running.portals.map(stopPortal));
		rmSync(scratch, { recursive: true, force: true });
	};
	stopOnSignals(cleanUp);
	try {
		const copy = join(scratch, "record.sqlite");
		const { session, lastEventAt } = prepareCopy(options, copy);
		const port = await freePort();
		await startPortal(
			{
				record: copy,
				port,
				lastEventAt,
				msAfterLastEvent: MS_AFTER_LAST_EVENT,
			},
			running,
		);
		const lastEventPort = await freePort();
		await startPortal(
			{
				record: copy,
				port: lastEventPort,
				lastEventAt,
				msAfterLastEvent: MS_AT_LAST_EVENT,
			},
			running,
		);
		const [portal] = running.portals as [ChildProcess];
		const base = apiOf(port);
		const lastEventBase = apiOf(lastEventPort);
		const projectBase = `${base}${projectPath(options.project)}`;
		const slice = await firstSlice(projectBase);
		const recorder = options.isNewReportWanted
			? new ReportRecorder(copy, lastEventAt)
			: undefined;
		const answers = answersOf(options, session, slice);
		await report({
			base,
			lastEventBase,
			firstAddress: `${projectBase}/activity`,
			answers,
			options,
			running: portal,
			recorder,
		});
	} finally {
		await cleanUp();
	}
}

function apiOf(port: number): string {
	return `http://127.0.0.1:${port}/api`;
}

function projectPath(project: string): string {
	return `/projects/${project}`;
}

// Ctrl-C and a kill stop the portal and remove the copy before the exit.
function stopOnSignals(cleanUp: () => Promise<void>): void {
	const exitCodes = { SIGINT: EXIT_AFTER_SIGINT, SIGTERM: EXIT_AFTER_SIGTERM };
	for (const [signal, exitCode] of Object.entries(exitCodes)) {
		process.once(signal, () => {
			void cleanUp().then(() => process.exit(exitCode));
		});
	}
}

function prepareCopy(options: Options, copy: string): Copy {
	copyFileSync(options.record, copy);
	const database = new DatabaseSync(copy);
	try {
		const found = {
			session: busiestSession(database),
			lastEventAt: lastEventTime(database),
		};
		const count = countEvents(database);
		if (options.size > count) {
			growByReports(database, options.size - count);
		}
		console.log(`record of ${count} events, run on ${countEvents(database)}`);
		return found;
	} finally {
		database.close();
	}
}

function countEvents(database: DatabaseSync): number {
	return Number(database.prepare("SELECT count(*) AS n FROM event").get()?.n);
}

function lastEventTime(database: DatabaseSync): string {
	return String(database.prepare("SELECT max(at) AS at FROM event").get()?.at);
}

function busiestSession(database: DatabaseSync): string {
	const row = database
		.prepare(
			`SELECT json_extract(actor, '$.session') AS session FROM event
			 WHERE kind IN ${REPORT_KINDS} GROUP BY session ORDER BY count(*) DESC LIMIT 1`,
		)
		.get();
	return String(row?.session);
}

// New events with new numbers, and the same project, session and details.
function growByReports(database: DatabaseSync, wanted: number): void {
	const reports = database
		.prepare(
			`SELECT at, project, actor, kind, details FROM event
			 WHERE kind IN ${REPORT_KINDS} ORDER BY sequence`,
		)
		.all();
	const insert = database.prepare(
		"INSERT INTO event (at, project, actor, kind, details) VALUES (?, ?, ?, ?, ?)",
	);
	database.exec("BEGIN");
	for (let added = 0; added < wanted; added++) {
		const report = reports[added % reports.length];
		insert.run(
			String(report?.at),
			String(report?.project),
			String(report?.actor),
			String(report?.kind),
			String(report?.details),
		);
	}
	database.exec("COMMIT");
}

// Records a report of the busiest session, each one a second after the one
// before, the first a second after the last event of the copy.
class ReportRecorder {
	readonly #database: DatabaseSync;
	readonly #template: { actor: string; project: string; details: string };
	#reportedAt: Temporal.Instant;

	constructor(record: string, lastEventAt: string) {
		this.#database = new DatabaseSync(record);
		this.#template = this.#findLastReport();
		this.#reportedAt = Temporal.Instant.from(lastEventAt);
	}

	record(): void {
		this.#reportedAt = this.#reportedAt.add({ seconds: 1 });
		const at = this.#reportedAt.toString({ fractionalSecondDigits: 9 });
		const { actor, project, details } = this.#template;
		const reported = { ...JSON.parse(details), madeAt: at };
		this.#database
			.prepare(
				"INSERT INTO event (at, project, actor, kind, details) VALUES (?, ?, ?, 'model-request-reported', ?)",
			)
			.run(at, project, actor, JSON.stringify(reported));
	}

	#findLastReport(): { actor: string; project: string; details: string } {
		const row = this.#database
			.prepare(
				`SELECT actor, project, details FROM event
				 WHERE kind = 'model-request-reported' ORDER BY sequence DESC LIMIT 1`,
			)
			.get();
		return {
			actor: String(row?.actor),
			project: String(row?.project),
			details: String(row?.details),
		};
	}
}

function freePort(): Promise<number> {
	return new Promise((done, fail) => {
		const server = createServer();
		server.once("error", fail);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" ? address?.port : undefined;
			server.close(() =>
				port === undefined ? fail(new Error("no free port")) : done(port),
			);
		});
	});
}

type PortalStart = {
	readonly record: string;
	readonly port: number;
	readonly lastEventAt: string;
	readonly msAfterLastEvent: number;
};

// The child is kept in `running` from the moment it is spawned, so that a
// start that fails or is stopped still has it stopped.
async function startPortal(
	{ record, port, lastEventAt, msAfterLastEvent }: PortalStart,
	running: { portals: ChildProcess[] },
): Promise<void> {
	await requireNothingAnswers(port);
	const fixedNow = Temporal.Instant.from(lastEventAt).add({
		milliseconds: msAfterLastEvent,
	});
	const portal = spawn(process.execPath, ["--import", FIXED_CLOCK, MAIN_FILE], {
		env: {
			...process.env,
			PORT: String(port),
			DATABASE_FILE: record,
			FIXED_NOW: fixedNow.toString(),
		},
		stdio: ["ignore", "pipe", "inherit"],
	});
	running.portals.push(portal);
	await listening(portal);
}

// A port still held by an old portal would answer with the old code's figures.
async function requireNothingAnswers(port: number): Promise<void> {
	const answered = await fetch(`http://127.0.0.1:${port}/api/projects`).then(
		() => true,
		() => false,
	);
	if (answered) {
		throw new Error(`Port ${port} is held by a portal; stop it first.`);
	}
}

function listening(portal: ChildProcess): Promise<void> {
	return new Promise((done, fail) => {
		const timer = setTimeout(
			() => fail(new Error("The portal did not start in time.")),
			START_WAIT_MS,
		);
		portal.once("exit", () => fail(new Error("The portal stopped at start.")));
		portal.stdout?.on("data", (chunk: Buffer) => {
			if (chunk.toString().includes(LISTENING_LINE)) {
				clearTimeout(timer);
				done();
			}
		});
	});
}

function stopPortal(portal: ChildProcess): Promise<void> {
	return new Promise((done) => {
		if (portal.exitCode !== null) {
			done();
			return;
		}
		const timer = setTimeout(() => portal.kill("SIGKILL"), STOP_WAIT_MS);
		portal.once("exit", () => {
			clearTimeout(timer);
			done();
		});
		portal.kill("SIGTERM");
	});
}

async function firstSlice(base: string): Promise<string> {
	const answer = (await (await fetch(`${base}/slices`)).json()) as {
		slices: { number: number }[];
	};
	const first = answer.slices[0];
	if (first === undefined) {
		throw new Error("The record has no slice to ask for.");
	}
	return String(first.number);
}

function answersOf(options: Options, session: string, slice: string): Answer[] {
	const project = projectPath(options.project);
	return [
		{ name: "standings", address: "/standings" },
		{ name: "activity", address: `${project}/activity` },
		{ name: "project", address: project },
		{ name: "work-item", address: `${project}/items/${options.item}` },
		{ name: "totals", address: `${project}/totals` },
		{ name: "retrospectives", address: `${project}/retrospectives` },
		{ name: "since-last", address: `${project}/retrospectives/since-last` },
		{ name: "periods", address: `${project}/retrospectives/periods` },
		{ name: "retrospective", address: `${project}/retrospectives/1` },
		{ name: "session", address: `${project}/sessions/${session}` },
		{ name: "briefing", address: `${project}/briefing` },
		{ name: "slice", address: `${project}/slices/${slice}` },
		{
			name: "timeline",
			address: `${project}/timeline?minutes=30`,
			isAtLastEvent: true,
		},
	];
}

type Asking = {
	readonly base: string;
	readonly lastEventBase: string;
	// The address asked first after the start.
	readonly firstAddress: string;
	readonly answers: readonly Answer[];
	readonly options: Options;
	readonly running: ChildProcess;
	readonly recorder: ReportRecorder | undefined;
};

async function report(asking: Asking): Promise<void> {
	const { firstAddress, answers, options, running } = asking;
	const afterStart = memoryOf(running);
	const first = await timeOnce(firstAddress);
	console.log(`first answer after start (activity): ${seconds(first.ms)}`);
	const afterFirst = memoryOf(running);
	if (options.saveDir !== undefined) {
		mkdirSync(options.saveDir, { recursive: true });
	}
	for (const answer of answers) {
		const middleMs = await timeAnswer(asking, answer);
		console.log(`${answer.name.padEnd(NAME_WIDTH)} ${seconds(middleMs)}`);
	}
	const afterLast = memoryOf(running);
	console.log(`memory after the start: ${megabytes(afterStart)}`);
	console.log(`memory after the first answer: ${megabytes(afterFirst)}`);
	console.log(
		`memory after the last answer: ${megabytes(afterLast)}, grown by ${megabytes(afterLast - afterFirst)}`,
	);
}

const NAME_WIDTH = "retrospectives".length;

async function timeAnswer(
	{ base, lastEventBase, options, recorder }: Asking,
	{ name, address, isAtLastEvent }: Answer,
): Promise<number> {
	const portalBase = isAtLastEvent ? lastEventBase : base;
	const times: number[] = [];
	for (let asked = 0; asked < TIMES_ASKED; asked++) {
		recorder?.record();
		const answer = await timeOnce(`${portalBase}${address}`);
		times.push(answer.ms);
		if (asked === 0 && options.saveDir !== undefined) {
			writeFileSync(join(options.saveDir, `${name}.json`), answer.body);
		}
	}
	return middle(times);
}

// The memory the process holds, in kilobytes, as the system counts it.
function memoryOf(portal: ChildProcess): number {
	const status = readFileSync(`/proc/${portal.pid}/status`, "utf8");
	return Number(/^VmRSS:\s+(\d+) kB/m.exec(status)?.[1]);
}

function megabytes(kilobytes: number): string {
	return `${(kilobytes / KILOBYTES_PER_MEGABYTE).toFixed(MEGABYTE_DIGITS)} MB`;
}

async function timeOnce(
	address: string,
): Promise<{ ms: number; body: string }> {
	const started = performance.now();
	const response = await fetch(address);
	const body = await response.text();
	const ms = performance.now() - started;
	if (!response.ok) {
		throw new Error(`${address} answered ${response.status}: ${body}`);
	}
	return { ms, body };
}

function middle(times: readonly number[]): number {
	const sorted = [...times].sort((one, other) => one - other);
	return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function seconds(ms: number): string {
	return `${(ms / MS_PER_SECOND).toFixed(SECOND_DIGITS)} s`;
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
});
