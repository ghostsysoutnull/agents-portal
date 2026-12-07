import type { Logger } from "../logging/logger.ts";
import { compareTimes } from "../record/is-before.ts";
import { KeptFileWriting } from "./kept-file-writing.ts";
import type { KeptProject, SentFile } from "./sent-file.ts";

// How much older the file's last pass of a project may be than the one in
// memory before a pass with no call writes the file.
const QUIET_WRITE_WAIT = Temporal.Duration.from({ minutes: 1 });

// What was sent to Telegram for each project, in memory, which a pass goes
// by, and in the file, which a restart goes on from. The file is read once,
// when it is made.
export class KeptSends {
	readonly #file: SentFile;
	readonly #writing: KeptFileWriting;
	readonly #kept: Map<string, KeptProject>;
	// The last pass of each project that the file holds.
	#written: ReadonlyMap<string, Temporal.Instant>;

	constructor(file: SentFile, logger: Logger) {
		this.#file = file;
		this.#writing = new KeptFileWriting(
			logger,
			`What was sent to Telegram could not be kept: ${file.path()}`,
		);
		this.#kept = new Map(file.read());
		this.#written = lastPassesOf(this.#kept);
	}

	find(project: string): KeptProject | undefined {
		return this.#kept.get(project);
	}

	// After a call that Telegram answered or refused: the file is written.
	keepAfterCall(project: string, kept: KeptProject): void {
		this.#kept.set(project, kept);
		this.#write();
	}

	// After a pass with nothing to say: the file is written only when the last
	// pass it holds for the project is more than a minute older.
	keepQuietPass(project: string, kept: KeptProject): void {
		this.#kept.set(project, kept);
		if (this.#isFileBehind(project, kept.lastPass)) {
			this.#write();
		}
	}

	#isFileBehind(project: string, lastPass: Temporal.Instant): boolean {
		const written = this.#written.get(project);
		return (
			written === undefined ||
			compareTimes(written.add(QUIET_WRITE_WAIT), lastPass) < 0
		);
	}

	#write(): void {
		if (this.#writing.write(() => this.#file.write(this.#kept))) {
			this.#written = lastPassesOf(this.#kept);
		}
	}
}

function lastPassesOf(
	kept: ReadonlyMap<string, KeptProject>,
): Map<string, Temporal.Instant> {
	return new Map(
		[...kept].map(([project, { lastPass }]) => [project, lastPass]),
	);
}
