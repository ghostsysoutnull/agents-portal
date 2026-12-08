import { z } from "zod";
import {
	findJsonAt,
	pathBesideRecord,
	writeThroughNewFile,
} from "./file-beside-record.ts";

const ENDING = ".telegram-read.json";

// The last update the reader handled through a bot, and when, by the
// portal's clock. Each bot numbers its updates on its own.
export type ReadPoint = {
	readonly bot: string;
	readonly update: number;
	readonly at: Temporal.Instant;
};

const FileInput = z.object({
	bot: z.string(),
	update: z.number().int().min(0),
	at: z.string(),
});

// The file that keeps what the reader handled, beside the record's file, so
// that a restart handles nothing twice.
export class ReadPointFile {
	readonly #path: string;

	constructor(path: string) {
		this.#path = path;
	}

	static besideRecord(databaseFile: string): ReadPointFile {
		return new ReadPointFile(pathBesideRecord(databaseFile, ENDING));
	}

	path(): string {
		return this.#path;
	}

	// A file that is not there, or that cannot be read as a read point, keeps
	// nothing.
	find(): ReadPoint | undefined {
		const parsed = FileInput.safeParse(findJsonAt(this.#path));
		if (!parsed.success) {
			return undefined;
		}
		const { bot, update, at } = parsed.data;
		const instant = findInstant(at);
		return instant === undefined ? undefined : { bot, update, at: instant };
	}

	// Throws what failed, and leaves the file as it was.
	write({ bot, update, at }: ReadPoint): void {
		const json = { bot, update, at: at.toString() };
		writeThroughNewFile(this.#path, `${JSON.stringify(json, null, "\t")}\n`);
	}
}

function findInstant(text: string): Temporal.Instant | undefined {
	try {
		return Temporal.Instant.from(text);
	} catch {
		return undefined;
	}
}
