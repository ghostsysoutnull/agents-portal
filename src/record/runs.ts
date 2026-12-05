import { readClaims, type SilenceRule } from "./claim-reading.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { RunReading } from "./run-reading.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";

// One model request. Its work item is the one its session held when the
// request was made; usage outside any claim has none.
export type UsageEntry = {
	readonly madeAt: Temporal.Instant;
	readonly model: string;
	readonly effort?: string;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cacheReadTokens: number;
	readonly cacheCreationTokens: number;
	readonly costUsd: number;
	readonly item?: string;
};

// The last tool run of a run: which tool, and when it ended.
export type ToolRun = {
	readonly tool: string;
	readonly madeAt: Temporal.Instant;
};

// A session's main run has no sub-agent.
export type Run = {
	readonly session: number;
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	readonly startedAt: Temporal.Instant;
	readonly lastReportAt?: Temporal.Instant;
	readonly lastToolRun?: ToolRun;
	readonly finishedAt?: Temporal.Instant;
	readonly usage: readonly UsageEntry[];
};

// Works the runs and their usage out from the reports in the log.
export class Runs {
	readonly #log: EventLog;
	readonly #silence: SilenceRule;

	constructor(log: EventLog, silence: SilenceRule) {
		this.#log = log;
		this.#silence = silence;
	}

	// The main run, then each sub-agent's run in the order they began.
	getOf(project: string, session: number): readonly Run[] {
		const runs = this.#read(project).filter((run) => run.session === session);
		if (runs.length === 0) {
			throw new UnknownSessionError(project, session);
		}
		return runs;
	}

	// From every session, each run with only its usage on the work item. A run
	// with no usage on it is left out.
	getOfWorkItem(item: string): readonly Run[] {
		return this.#read(projectKeyOf(item))
			.map((run) => ({
				...run,
				usage: run.usage.filter((entry) => entry.item === item),
			}))
			.filter((run) => run.usage.length > 0);
	}

	// A report may arrive after the claim it was made in has ended, so the
	// claims are read to the end before any usage is given its work item.
	#read(project: string): readonly Run[] {
		const events = this.#log.getEvents(project);
		const claims = readClaims(events, this.#silence, this.#log.now());
		const reading = new RunReading([...claims.getEnded(), ...claims.getHeld()]);
		for (const event of events) {
			reading.apply(event);
		}
		return reading.getRuns();
	}
}
