import type { Logger } from "../logging/logger.ts";

// Writes a file of what was sent to Telegram. That it could not be written is
// logged once, and not again until a write has worked: what is in memory
// stays, so nothing is sent twice while the portal runs.
export class KeptFileWriting {
	readonly #logger: Logger;
	readonly #failedLine: string;
	#isFailing = false;

	constructor(logger: Logger, failedLine: string) {
		this.#logger = logger;
		this.#failedLine = failedLine;
	}

	// Answers whether it was written.
	write(writeFile: () => void): boolean {
		if (succeeds(writeFile)) {
			this.#isFailing = false;
			return true;
		}
		if (!this.#isFailing) {
			this.#logger.log(this.#failedLine);
		}
		this.#isFailing = true;
		return false;
	}
}

function succeeds(step: () => void): boolean {
	try {
		step();
		return true;
	} catch {
		return false;
	}
}
