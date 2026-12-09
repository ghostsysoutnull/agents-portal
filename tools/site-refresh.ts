// Usage: node tools/site-refresh.ts <address> <day> <page> <new page> <bot file>
//
// The part of tools/site-refresh.sh that reads the portal. Asks the portal at
// <address> for the project's sessions and totals, and writes <page> with
// their figures, and <day> as the day of the pictures and of the figures,
// into <new page>. Prints each figure that changed, one to a line, as
// "name: before -> after". Writes the Telegram bot's name into <bot file>,
// and never prints it; the file is empty while Telegram is not connected.
// Fails when the portal does not answer within 30 seconds, an address of
// the API answers with anything but 200 or with another shape, or fewer than
// two sessions are live. The new page may be written by then: it is in the
// command's temporary folder, which site-refresh.sh removes.
import { readFileSync, writeFileSync } from "node:fs";
import type { z } from "zod";
import {
	activitySchema,
	type FigureChange,
	figuresOf,
	requireLiveSessions,
	sessionsSchema,
	totalsSchema,
	writeFigures,
} from "./site-figures.ts";

const PROJECT = "AP";
const API_WAIT_MS = 30_000;
const MS_PER_SECOND = 1000;
const HTTP_OK = 200;
const USAGE =
	"Usage: node tools/site-refresh.ts <address> <day> <page> <new page> <bot file>";

export type Refresh = {
	readonly address: string;
	readonly day: string;
	readonly page: string;
	readonly newPage: string;
};

// The portal's API, asked as `fetch` asks it.
export type Ask = (address: string, init: RequestInit) => Promise<Response>;

export type Api = {
	readonly ask: Ask;
	// How long an address is waited for before the run fails.
	readonly waitMs: number;
};

export async function refreshFigures(
	refresh: Refresh,
	api: Api,
): Promise<readonly FigureChange[]> {
	const project = `${refresh.address}/api/projects/${PROJECT}`;
	const sessions = await answerOf(`${project}/sessions`, sessionsSchema, api);
	requireLiveSessions(sessions);
	const totals = await answerOf(`${project}/totals`, totalsSchema, api);
	const figures = figuresOf({ totals, sessions, day: refresh.day });
	const written = writeFigures(readFileSync(refresh.page, "utf8"), figures);
	writeFileSync(refresh.newPage, written.html);
	return written.changes;
}

// The Telegram bot's name, or undefined while Telegram is not connected.
export async function findBotName(
	address: string,
	api: Api,
): Promise<string | undefined> {
	const activity = await answerOf(
		`${address}/api/projects/${PROJECT}/activity`,
		activitySchema,
		api,
	);
	return activity.telegram.bot;
}

async function answerOf<Answer>(
	address: string,
	schema: z.ZodType<Answer>,
	api: Api,
): Promise<Answer> {
	const response = await responseOf(address, api);
	if (response.status !== HTTP_OK) {
		throw new Error(
			`${address} answered ${response.status}; check the address and that the portal is the one with the record.`,
		);
	}
	const parsed = schema.safeParse(await bodyOf(address, response));
	if (!parsed.success) {
		throw new Error(
			`${address} answered with another shape than this code reads: ${issuesOf(parsed.error)}; check that the portal runs the same version as this folder.`,
		);
	}
	return parsed.data;
}

async function responseOf(address: string, api: Api): Promise<Response> {
	const signal = AbortSignal.timeout(api.waitMs);
	try {
		return await api.ask(address, { signal });
	} catch (error) {
		const why = signal.aborted
			? `no answer in ${api.waitMs / MS_PER_SECOND} seconds`
			: messageOf(error);
		throw new Error(
			`The portal does not answer at ${address} (${why}); start it, or give its address as the first argument.`,
		);
	}
}

async function bodyOf(address: string, response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		throw new Error(
			`${address} answered with something that is not JSON; check that the address is the portal's.`,
		);
	}
}

// Each field that was not as expected, with zod's words for it, such as
// "time.workingMs is not as expected (Invalid input: expected number, received undefined)".
function issuesOf(error: z.ZodError): string {
	return error.issues
		.map(
			(issue) =>
				`${issue.path.join(".") || "the answer"} is not as expected (${issue.message})`,
		)
		.join(", ");
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

async function run(args: readonly string[]): Promise<number> {
	const [address, day, page, newPage, botFile] = args;
	if (
		address === undefined ||
		day === undefined ||
		page === undefined ||
		newPage === undefined ||
		botFile === undefined
	) {
		process.stderr.write(`${USAGE}\n`);
		return 1;
	}
	return await refreshAndPrint({ address, day, page, newPage }, botFile);
}

async function refreshAndPrint(
	refresh: Refresh,
	botFile: string,
): Promise<number> {
	const api = { ask: fetch, waitMs: API_WAIT_MS };
	try {
		const changes = await refreshFigures(refresh, api);
		writeFileSync(botFile, (await findBotName(refresh.address, api)) ?? "");
		for (const change of changes) {
			console.log(`${change.name}: ${change.before} -> ${change.after}`);
		}
		return 0;
	} catch (error) {
		process.stderr.write(`FAILED: ${messageOf(error)}\n`);
		return 1;
	}
}

if (import.meta.main) {
	process.exitCode = await run(process.argv.slice(2));
}
