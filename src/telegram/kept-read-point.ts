import type { Logger } from "../logging/logger.ts";
import type { Clock } from "../record/clock.ts";
import { KeptFileWriting } from "./kept-file-writing.ts";
import type { ReadPoint, ReadPointFile } from "./read-point-file.ts";

// Telegram's docs say that after a week with no update the next update_id is
// chosen at random, so an older number could be higher than it and drop it.
// By then every update handled was dropped by the calls after it.
const LONGEST_KEPT = Temporal.Duration.from({ days: 6 });

export type KeptReadPointSetup = {
	readonly file: ReadPointFile;
	readonly clock: Clock;
	readonly logger: Logger;
};

// The last update the reader handled, in memory, which the reader goes by,
// and in the file, which a restart goes on from. The file is read once, when
// it is made.
export class KeptReadPoint {
	readonly #file: ReadPointFile;
	readonly #clock: Clock;
	readonly #writing: KeptFileWriting;
	#point: ReadPoint | undefined;

	constructor({ file, clock, logger }: KeptReadPointSetup) {
		this.#file = file;
		this.#clock = clock;
		this.#writing = new KeptFileWriting(
			logger,
			`What was read from Telegram could not be kept: ${file.path()}`,
		);
		this.#point = file.find();
	}

	// The offset of the next call through the bot: past the update kept for
	// it, when that was handled less than 6 days ago, and none otherwise.
	findOffset(bot: string): number | undefined {
		const point = this.#point;
		if (point?.bot !== bot || this.#isTooOld(point)) {
			return undefined;
		}
		return point.update + 1;
	}

	// Once the update is handled, before the next: the file is written.
	keep(bot: string, update: number): void {
		const point = { bot, update, at: this.#clock.now() };
		this.#point = point;
		this.#writing.write(() => this.#file.write(point));
	}

	#isTooOld({ at }: ReadPoint): boolean {
		return (
			Temporal.Duration.compare(at.until(this.#clock.now()), LONGEST_KEPT) >= 0
		);
	}
}
