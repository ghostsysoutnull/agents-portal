import { sum } from "../sum.ts";
import type { RecordedEvent, ToolCallDetails } from "./event.ts";
import type { EventLog } from "./event-log.ts";
import type { Runs, UsageEntry } from "./runs.ts";
import type { Sessions } from "./sessions.ts";
import { tokensOf } from "./usage-totals.ts";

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
		const measured = measuredIn(
			this.#log.getEvents(project).filter((event) => isBy(event, session)),
		);
		const usage = this.#runs
			.getOf(project, session)
			.flatMap((run) => run.usage);
		return overheadOf(measured, usage);
	}
}

function isBy(event: RecordedEvent, session: number): boolean {
	return event.actor.kind === "session" && event.actor.session === session;
}

export function measuredIn(
	events: readonly RecordedEvent[],
): ToolCallDetails[] {
	return events.flatMap((event) =>
		event.kind === "tool-call-measured" ? [event.details] : [],
	);
}

// The share is over the tokens of the usage, when there are any.
export function overheadOf(
	measured: readonly ToolCallDetails[],
	usage: readonly UsageEntry[],
): Overhead {
	const overhead = sizesOf(measured);
	const usageTokens = sum(usage.map(tokensOf));
	if (usageTokens === 0) {
		return overhead;
	}
	return {
		...overhead,
		estimatedShare: overhead.estimatedTokens / usageTokens,
	};
}

// The bytes are added up first, so that each call is not rounded on its own.
function sizesOf(measured: readonly ToolCallDetails[]): Overhead {
	const inputBytes = sum(measured.map((call) => call.inputBytes));
	const resultBytes = sum(measured.map((call) => call.resultBytes));
	return {
		calls: measured.length,
		inputBytes,
		resultBytes,
		estimatedTokens: Math.ceil((inputBytes + resultBytes) / BYTES_PER_TOKEN),
	};
}
