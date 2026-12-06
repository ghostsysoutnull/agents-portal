import { existsSync, readFileSync, rmSync } from "node:fs";
import { z } from "zod";
import type { Connection, ConnectionReading } from "./connection.ts";
import { ConnectionFileError } from "./connection-file-error.ts";
import { pathBesideRecord, writeThroughNewFile } from "./file-beside-record.ts";

const ENDING = ".telegram.json";

const filledText = z.string().min(1);
const CONNECTION_KEYS = {
	token: filledText,
	chat: z.number().int(),
	bot: filledText,
	account: filledText,
};
const ConnectionInput = z.object(CONNECTION_KEYS);

// The file that holds the connection, beside the record's file. It is read
// anew each time, so that a connection made meanwhile needs no restart.
export class ConnectionFile {
	readonly #path: string;

	constructor(path: string) {
		this.#path = path;
	}

	static besideRecord(databaseFile: string): ConnectionFile {
		return new ConnectionFile(connectionFilePath(databaseFile));
	}

	path(): string {
		return this.#path;
	}

	// A missing file is "not connected"; anything else at the path that fails
	// to be read, such as a folder, "cannot be opened".
	read(): ConnectionReading {
		try {
			return readingOf(readFileSync(this.#path, "utf8"));
		} catch (error) {
			return isMissingFile(error)
				? { kind: "not connected" }
				: cannotBeRead("cannot be opened");
		}
	}

	// Throws ConnectionFileError when it cannot be written, and leaves what was
	// at the path as it was, with no .new file. The file is owner-only before
	// the key goes into it.
	write(connection: Connection): void {
		try {
			writeThroughNewFile(this.#path, textOf(connection));
		} catch {
			throw new ConnectionFileError(`${this.#path} cannot be written`);
		}
	}

	isThere(): boolean {
		return existsSync(this.#path);
	}

	// Throws ConnectionFileError when what is at the path cannot be removed.
	remove(): void {
		try {
			rmSync(this.#path, { force: true });
		} catch {
			throw new ConnectionFileError(`${this.#path} could not be removed`);
		}
	}
}

export function connectionFilePath(databaseFile: string): string {
	return pathBesideRecord(databaseFile, ENDING);
}

function textOf({ token, chat, bot, account }: Connection): string {
	return `${JSON.stringify({ token, chat, bot, account }, null, "\t")}\n`;
}

function isMissingFile(error: unknown): boolean {
	return (error as NodeJS.ErrnoException).code === "ENOENT";
}

// The reason is always one of the fixed texts: the JSON reader's own words
// quote the file, and so the key.
function readingOf(text: string): ConnectionReading {
	const json = jsonIn(text);
	if (json === undefined) {
		return cannotBeRead("is not JSON");
	}
	if (!isObject(json.value)) {
		return cannotBeRead("is not a JSON object");
	}
	const fault = findFault(json.value);
	if (fault !== undefined) {
		return cannotBeRead(fault);
	}
	return { kind: "connected", connection: ConnectionInput.parse(json.value) };
}

function jsonIn(text: string): { readonly value: unknown } | undefined {
	try {
		return { value: JSON.parse(text) };
	} catch {
		return undefined;
	}
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findFault(fields: Record<string, unknown>): string | undefined {
	for (const [key, check] of Object.entries(CONNECTION_KEYS)) {
		if (!Object.hasOwn(fields, key)) {
			return `lacks ${key}`;
		}
		if (!check.safeParse(fields[key]).success) {
			return `has a wrong ${key}`;
		}
	}
	return undefined;
}

function cannotBeRead(reason: string): ConnectionReading {
	return { kind: "cannot be read", reason };
}
