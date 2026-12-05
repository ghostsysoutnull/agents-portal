import type { RecordedEvent, ToolCallDetails } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Run, Runs } from "./runs.ts";
import type { Sessions } from "./sessions.ts";

// A fixed ratio: the portal does not count tokens itself.
const BYTES_PER_TOKEN = 4;

// One call of the portal's own MCP tools, made by a session.
export type ToolCall = ToolCallDetails & {
	readonly project: string;
	readonly session: number;
};

// How much of a session's tokens went on calls of the portal's own MCP tools.
// The share is there only when the session's tokens are known.
export type Overhead = {
	readonly calls: number;
	readonly inputBytes: number;
	readonly resultBytes: number;
	readonly estimatedTokens: number;
	readonly estimatedShare?: number;
};

// Records the sizes of the calls of the portal's own MCP tools, and works a
// session's overhead out from them.
export class ToolCalls {
	readonly #log: EventLog;
	readonly #sessions: Sessions;
	readonly #runs: Runs;

	constructor(log: EventLog, sessions: Sessions, runs: Runs) {
		this.#log = log;
		this.#sessions = sessions;
		this.#runs = runs;
	}

	// Not refused for an ended session: the handoff's own call is measured
	// after the handoff.
	measure({ project, session, ...details }: ToolCall): void {
		this.#sessions.get(project, session);
		this.#log.add({
			project,
			actor: { kind: "session", session },
			kind: "tool-call-measured",
			details,
		});
	}

	getOverheadOf(project: string, session: number): Overhead {
		this.#sessions.get(project, session);
		const measured = measuredBy(this.#log.getEvents(project), session);
		const overhead = overheadOf(measured);
		const sessionTokens = tokensOf(this.#runs.getOf(project, session));
		if (sessionTokens === 0) {
			return overhead;
		}
		return {
			...overhead,
			estimatedShare: overhead.estimatedTokens / sessionTokens,
		};
	}
}

function measuredBy(
	events: readonly RecordedEvent[],
	session: number,
): ToolCallDetails[] {
	return events.flatMap((event) =>
		event.kind === "tool-call-measured" &&
		event.actor.kind === "session" &&
		event.actor.session === session
			? [event.details]
			: [],
	);
}

// The bytes are added up first, so that each call is not rounded on its own.
function overheadOf(measured: readonly ToolCallDetails[]): Overhead {
	const inputBytes = sum(measured.map((call) => call.inputBytes));
	const resultBytes = sum(measured.map((call) => call.resultBytes));
	return {
		calls: measured.length,
		inputBytes,
		resultBytes,
		estimatedTokens: Math.ceil((inputBytes + resultBytes) / BYTES_PER_TOKEN),
	};
}

// All four kinds, of all the session's runs.
function tokensOf(runs: readonly Run[]): number {
	return sum(
		runs
			.flatMap((run) => run.usage)
			.map(
				(entry) =>
					entry.inputTokens +
					entry.outputTokens +
					entry.cacheReadTokens +
					entry.cacheCreationTokens,
			),
	);
}

function sum(numbers: readonly number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}
