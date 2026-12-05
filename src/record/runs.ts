import type { SilenceRule } from "./claim-reading.ts";
import type { EventLog } from "./event-log.ts";
import { projectKeyOf } from "./project-key-of.ts";
import { Stretches } from "./stretches.ts";
import { UnknownSessionError } from "./unknown-session-error.ts";
import { heldStretches, readWork } from "./work-reading.ts";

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

// A session's main run has no sub-agent. Its working time is the time its own
// model requests and tool runs were under way.
export type Run = {
	readonly session: number;
	readonly subAgentId?: string;
	readonly subAgentType?: string;
	readonly startedAt: Temporal.Instant;
	readonly lastReportAt?: Temporal.Instant;
	readonly lastToolRun?: ToolRun;
	readonly finishedAt?: Temporal.Instant;
	readonly usage: readonly UsageEntry[];
	readonly workingMs: number;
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
		const runs = readWork(this.#log, this.#silence, project)
			.runs.filter((run) => run.session === session)
			.map(({ underWay: _underWay, ...run }) => run);
		if (runs.length === 0) {
			throw new UnknownSessionError(project, session);
		}
		return runs;
	}

	// From every session, each run with only its usage on the work item, and
	// only its working time inside its session's claims on it. A run with no
	// usage on it is left out.
	getOfWorkItem(item: string): readonly Run[] {
		const { runs, claims } = readWork(
			this.#log,
			this.#silence,
			projectKeyOf(item),
		);
		return runs
			.map(({ underWay, ...run }) => ({
				...run,
				usage: run.usage.filter((entry) => entry.item === item),
				workingMs: new Stretches(underWay)
					.cutTo(heldStretches(claims, run.session, item))
					.lengthMs(),
			}))
			.filter((run) => run.usage.length > 0);
	}
}
