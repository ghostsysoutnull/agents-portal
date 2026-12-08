import assert from "node:assert/strict";
import type { Html } from "../../src/pages/html.ts";

// The text of the one script of a page's part.
export function scriptOf(part: Html): string {
	const source = /<script>\n([\s\S]*?)<\/script>/.exec(part.toString())?.[1];
	assert.ok(source, "the part has a script");
	return source;
}

// Runs a script without a browser: the names given stand in for what the
// browser has, and what the script defines of the names asked for is
// answered.
export function runScript(
	source: string,
	standIns: Readonly<Record<string, unknown>>,
	asked: readonly string[],
): Record<string, unknown> {
	const names = Object.keys(standIns);
	return new Function(...names, `${source} return { ${asked.join(", ")} };`)(
		...Object.values(standIns),
	);
}

// A call whose answer the test gives when it chooses.
export class PendingCall<T> {
	readonly promise: Promise<T>;
	readonly #resolvers: PromiseWithResolvers<T>;

	constructor() {
		this.#resolvers = Promise.withResolvers<T>();
		this.promise = this.#resolvers.promise;
	}

	answer(value: T): void {
		this.#resolvers.resolve(value);
	}

	fail(error: Error): void {
		this.#resolvers.reject(error);
	}
}

type Timer = {
	readonly id: number;
	readonly dueAt: number;
	readonly run: () => void;
};

// The browser's timers, moved by the test: a timer runs when the test has
// moved the clock to its time, unless it was cleared first.
export class StandInTimers {
	#now = 0;
	#nextId = 1;
	#timers: Timer[] = [];

	setTimeout = (run: () => void, milliseconds: number): number => {
		const id = this.#nextId++;
		this.#timers.push({ id, dueAt: this.#now + milliseconds, run });
		return id;
	};

	clearTimeout = (id: number | undefined): void => {
		this.#timers = this.#timers.filter((timer) => timer.id !== id);
	};

	// For a script that sets a timer as it loads, which a test does not want.
	clearAll(): void {
		this.#timers = [];
	}

	get pendingCount(): number {
		return this.#timers.length;
	}

	advance(milliseconds: number): void {
		this.#now += milliseconds;
		const due = this.#timers.filter((timer) => timer.dueAt <= this.#now);
		this.#timers = this.#timers.filter((timer) => timer.dueAt > this.#now);
		for (const timer of due) {
			timer.run();
		}
	}
}
