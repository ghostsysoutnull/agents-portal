import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { DEFAULT_SILENCE_LIMIT } from "./record/silence.ts";

export type Settings = {
	readonly port: number;
	readonly databaseFile: string;
	readonly silenceLimit: Temporal.Duration;
	readonly telegramApiUrl: string;
};

// Where the settings are read: the folder of the code that runs, and the home
// folder under which the real record is. A test gives its own.
export type Whereabouts = {
	readonly codeFolder: string;
	readonly homeFolder: string;
};

export const DEFAULT_PORT = 4270;

// Fixed under the home folder: XDG_DATA_HOME does not move it, so that the
// service and a terminal never disagree on where the real record is.
const RECORD_FOLDER_IN_HOME = ".local/share/agents-portal";
const REAL_RECORD_NAME = "portal.sqlite";

// Written by tools/portal-service.sh install: the one folder whose code,
// pushed code alone, opens the real record.
const SERVICE_FOLDER_FILE_NAME = "service-folder";

const DEFAULT_TELEGRAM_API_URL = "https://api.telegram.org";

const MAX_PORT = 65535;
const MINUTES_IN_A_DAY = 1440;

const WEB_PROTOCOLS = ["http:", "https:"];

const DATA_FILE_MESSAGE =
	"DATABASE_FILE takes the path of a file; the scripts in tools/ name the real record when it is not set";

const REAL_RECORD_OUTSIDE_SERVICE_FOLDER =
	"DATABASE_FILE names the real record, which only the code of the service's folder opens; leave DATABASE_FILE unset for the real portal, or name a file of your own";

// SQLite opens a name that starts so as an address, not as a path.
const SQLITE_ADDRESS_START = "file:";

const FILE_ADDRESS_MESSAGE =
	"DATABASE_FILE takes the path of a file, not an address that starts with file:";

const noServiceFolderNamed = (file: string) =>
	`DATABASE_FILE names the real record, but ${file} does not say which folder's code opens it; run: bash tools/portal-service.sh install`;

const REAL_RECORD_SILENCE_LIMIT =
	"SILENCE_LIMIT_MINUTES needs DATABASE_FILE to name a file other than the real record, which is worked out with 30 minutes";

// An empty value is a mistake, not "not set", so it is refused.
const whole = (name: string, highest: number) => {
	const message = `${name} takes a whole number from 1 to ${highest}`;
	return z
		.string()
		.regex(/^\d+$/, message)
		.transform(Number)
		.refine((value) => value >= 1 && value <= highest, message);
};

const SettingsInput = z.object({
	PORT: whole("PORT", MAX_PORT).default(DEFAULT_PORT),
	DATABASE_FILE: z
		.string({ error: DATA_FILE_MESSAGE })
		.min(1, DATA_FILE_MESSAGE)
		.refine(
			(file) => !file.startsWith(SQLITE_ADDRESS_START),
			FILE_ADDRESS_MESSAGE,
		),
	SILENCE_LIMIT_MINUTES: whole(
		"SILENCE_LIMIT_MINUTES",
		MINUTES_IN_A_DAY,
	).optional(),
	TELEGRAM_API_URL: z
		.string()
		.refine(
			isWebAddress,
			"TELEGRAM_API_URL takes an address that starts with http:// or https://",
		)
		.transform(withoutEndingSlashes)
		.default(DEFAULT_TELEGRAM_API_URL),
});

type ParsedSettings = z.infer<typeof SettingsInput>;

export function readSettings(
	env: Readonly<Record<string, string | undefined>>,
	whereabouts: Whereabouts = thisPortal(),
): Settings {
	const parsed = SettingsInput.safeParse(env);
	if (!parsed.success) {
		throw new Error(parsed.error.issues.map(describe).join("; "));
	}
	refuseOnRealRecord(parsed.data, whereabouts);
	const minutes = parsed.data.SILENCE_LIMIT_MINUTES;
	return {
		port: parsed.data.PORT,
		databaseFile: parsed.data.DATABASE_FILE,
		silenceLimit:
			minutes === undefined
				? DEFAULT_SILENCE_LIMIT
				: Temporal.Duration.from({ minutes }),
		telegramApiUrl: parsed.data.TELEGRAM_API_URL,
	};
}

function thisPortal(): Whereabouts {
	return { codeFolder: portalFolder(), homeFolder: homedir() };
}

// The folder the portal's code runs from, with no slash at its end.
export function portalFolder(): string {
	return withoutEndingSlashes(fileURLToPath(new URL("..", import.meta.url)));
}

function refuseOnRealRecord(
	settings: ParsedSettings,
	{ codeFolder, homeFolder }: Whereabouts,
): void {
	const recordFolder = join(homeFolder, RECORD_FOLDER_IN_HOME);
	if (
		!isSamePath(settings.DATABASE_FILE, join(recordFolder, REAL_RECORD_NAME))
	) {
		return;
	}
	const serviceFolderFile = join(recordFolder, SERVICE_FOLDER_FILE_NAME);
	const serviceFolder = findServiceFolder(serviceFolderFile);
	if (serviceFolder === undefined) {
		throw new Error(noServiceFolderNamed(serviceFolderFile));
	}
	if (!isSamePath(codeFolder, serviceFolder)) {
		throw new Error(REAL_RECORD_OUTSIDE_SERVICE_FOLDER);
	}
	if (settings.SILENCE_LIMIT_MINUTES !== undefined) {
		throw new Error(REAL_RECORD_SILENCE_LIMIT);
	}
}

// The folder the file names, or undefined when it is missing, cannot be read
// or names none.
function findServiceFolder(file: string): string | undefined {
	try {
		const folder = readFileSync(file, "utf8").trim();
		return folder === "" ? undefined : folder;
	} catch {
		return undefined;
	}
}

// Whether the system leads both paths to one file or folder: through symbolic
// links, and through hard links when both exist.
function isSamePath(path: string, otherPath: string): boolean {
	const one = canonicalPath(path);
	const other = canonicalPath(otherPath);
	return one === other || isSameInode(one, other);
}

function isSameInode(path: string, otherPath: string): boolean {
	const one = statSync(path, { throwIfNoEntry: false });
	const other = statSync(otherPath, { throwIfNoEntry: false });
	return (
		one !== undefined &&
		other !== undefined &&
		one.dev === other.dev &&
		one.ino === other.ino
	);
}

// The path followed part by part as the system follows it: a symbolic link is
// resolved before a ".." after it, which path.resolve would take away by its
// letters first. Parts that do not exist are joined on as they are written.
function canonicalPath(path: string): string {
	const absolute = isAbsolute(path) ? path : `${process.cwd()}/${path}`;
	return absolute.split("/").reduce(followed, "/");
}

// The folder is canonical already.
function followed(folder: string, part: string): string {
	if (part === "" || part === ".") {
		return folder;
	}
	if (part === "..") {
		return dirname(folder);
	}
	const next = join(folder, part);
	return existsSync(next) ? realpathSync(next) : next;
}

function isWebAddress(text: string): boolean {
	if (!URL.canParse(text)) {
		return false;
	}
	const address = new URL(text);
	return WEB_PROTOCOLS.includes(address.protocol) && address.hostname !== "";
}

function withoutEndingSlashes(address: string): string {
	return address.replace(/\/+$/, "");
}

function describe(issue: z.core.$ZodIssue): string {
	return issue.message;
}
