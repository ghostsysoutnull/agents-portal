import { readFileSync } from "node:fs";
import { z } from "zod";
import { pathBesideRecord, writeThroughNewFile } from "./file-beside-record.ts";

const ENDING = ".telegram-sent.json";

// What is kept of what was sent to Telegram for one project: the time at or
// before which nothing is sent any more, the time of the last pass that was
// kept, and the keys of the entries sent since the floor.
export type KeptProject = {
	readonly floor: Temporal.Instant;
	readonly lastPass: Temporal.Instant;
	readonly sent: readonly string[];
};

// What is kept, by the project's key.
export type KeptProjects = ReadonlyMap<string, KeptProject>;

const instantText = z.string().refine(isInstant);

const FileInput = z.record(
	z.string(),
	z.object({
		floor: instantText,
		lastPass: instantText,
		sent: z.array(z.string()),
	}),
);

// The file that keeps what was sent to Telegram, beside the record's file, so
// that a restart sends nothing twice.
export class SentFile {
	readonly #path: string;

	constructor(path: string) {
		this.#path = path;
	}

	static besideRecord(databaseFile: string): SentFile {
		return new SentFile(pathBesideRecord(databaseFile, ENDING));
	}

	path(): string {
		return this.#path;
	}

	// A file that is not there, or that cannot be read as what is kept, keeps
	// nothing.
	read(): KeptProjects {
		const parsed = FileInput.safeParse(this.#findJson());
		return parsed.success ? keptOf(parsed.data) : new Map();
	}

	// Throws what failed, and leaves the file as it was.
	write(kept: KeptProjects): void {
		writeThroughNewFile(this.#path, textOf(kept));
	}

	#findJson(): unknown {
		try {
			return JSON.parse(readFileSync(this.#path, "utf8"));
		} catch {
			return undefined;
		}
	}
}

function keptOf(fileInput: z.infer<typeof FileInput>): KeptProjects {
	return new Map(
		Object.entries(fileInput).map(([project, { floor, lastPass, sent }]) => [
			project,
			{
				floor: Temporal.Instant.from(floor),
				lastPass: Temporal.Instant.from(lastPass),
				sent,
			},
		]),
	);
}

function textOf(kept: KeptProjects): string {
	const json = Object.fromEntries(
		[...kept].map(([project, { floor, lastPass, sent }]) => [
			project,
			{ floor: floor.toString(), lastPass: lastPass.toString(), sent },
		]),
	);
	return `${JSON.stringify(json, null, "\t")}\n`;
}

function isInstant(text: string): boolean {
	try {
		Temporal.Instant.from(text);
		return true;
	} catch {
		return false;
	}
}
