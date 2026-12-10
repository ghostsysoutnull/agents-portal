import { setTimeout as sleep } from "node:timers/promises";

// How often the portal looks whether a group it stopped has ended.
const ENDED_POLL_MS = 100;

// The process group a script leads: the script and every program it started
// that stayed in its group, git and ssh among them.
export class ScriptGroup {
	readonly #id: number;
	readonly #grace: Temporal.Duration;
	#stopping: Promise<void> | undefined;

	// The group's id is the process id of the script that leads it.
	constructor(id: number, grace: Temporal.Duration) {
		this.#id = id;
		this.#grace = grace;
	}

	// SIGTERM to the group, then SIGKILL when it has not ended after the
	// grace; done once the whole group has ended, as git may still be
	// deleting what it wrote after the script itself has ended. Asked again,
	// it is the same stop.
	stop(): Promise<void> {
		this.#stopping ??= this.#stopNow();
		return this.#stopping;
	}

	// The stop under way, once one was asked.
	findStop(): Promise<void> | undefined {
		return this.#stopping;
	}

	async #stopNow(): Promise<void> {
		this.#send("SIGTERM");
		if (await this.#hasEndedWithin(this.#grace.total("milliseconds"))) {
			return;
		}
		this.#send("SIGKILL");
		await this.#hasEndedWithin(Number.POSITIVE_INFINITY);
	}

	async #hasEndedWithin(milliseconds: number): Promise<boolean> {
		const deadline = performance.now() + milliseconds;
		while (!this.#hasEnded()) {
			if (performance.now() >= deadline) {
				return false;
			}
			await sleep(ENDED_POLL_MS);
		}
		return true;
	}

	// A group has ended when signal 0 to it fails.
	#hasEnded(): boolean {
		try {
			process.kill(-this.#id, 0);
			return false;
		} catch {
			return true;
		}
	}

	// A group that has ended already is left as it is.
	#send(signal: NodeJS.Signals): void {
		try {
			process.kill(-this.#id, signal);
		} catch {
			// It ended before the signal.
		}
	}
}
